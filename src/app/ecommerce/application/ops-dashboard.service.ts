import { Injectable, inject } from '@angular/core';
import {
  EMPTY,
  Observable,
  Subject,
  bufferTime,
  catchError,
  concatMap,
  exhaustMap,
  forkJoin,
  from,
  groupBy,
  map,
  mergeMap,
  of,
  pairwise,
  reduce,
  scan,
  shareReplay,
  startWith,
  switchMap,
  timer,
  toArray,
  withLatestFrom,
} from 'rxjs';
import { CatalogReader, OrderReader, StockFeed } from '../data/ports';
import { Order, OrderStatus, Product, User } from '../domain/models';
import { toShopApiError } from '../domain/shop-error';
import { retryWithBackoff } from '../rx/operators';
import { ProductCatalog } from './product-catalog.service';
import { ReferenceData } from './reference-data.service';
import { StockLevels } from './stock-levels.service';

export interface OrderPoll {
  readonly orders: readonly Order[];
  readonly lastError: string | null;
  readonly polledAt: number;
}

export interface StatusChange {
  readonly orderId: number;
  readonly from: OrderStatus;
  readonly to: OrderStatus;
  readonly at: number;
}

export interface RevenueRow {
  readonly status: OrderStatus;
  readonly orders: number;
  readonly revenue: number;
}

export interface Customer360 {
  readonly user: User;
  readonly orders: readonly Order[];
  readonly lifetimeValue: number;
  /** Items resolved against the catalogue; `null` title = the product no longer exists. */
  readonly items: ReadonlyArray<{ productId: number; title: string | null; quantity: number }>;
}

/**
 * Operations dashboard read-models. Everything here is a long-lived stream, so every
 * public member documents (a) who owns the subscription and (b) how it stops.
 */
@Injectable()
export class OpsDashboard {
  private readonly orderReader = inject(OrderReader);
  private readonly catalogReader = inject(CatalogReader);
  private readonly feed = inject(StockFeed);
  private readonly stock = inject(StockLevels);
  private readonly catalog = inject(ProductCatalog);
  private readonly reference = inject(ReferenceData);

  /** UI flips this; polling stops/starts without re-creating anything. */
  private readonly paused$ = new Subject<boolean>();

  setPaused(paused: boolean): void {
    this.paused$.next(paused);
  }

  /**
   * SCENARIO 11 - POLLING THAT CANNOT PILE UP:
   *
   *  - `timer(0, 5000)` ticks on a schedule, but `exhaustMap` DROPS ticks while the
   *    previous request is still running. With switchMap a slow backend would have every
   *    request cancelled by the next tick (nothing ever completes); with mergeMap requests
   *    pile up and DDoS your own API.
   *  - Pause/resume = `switchMap(paused => paused ? EMPTY : timer(...))`. Resuming builds a
   *    brand new timer, so it polls immediately instead of waiting out the old interval.
   *  - `catchError` sits INSIDE exhaustMap, next to the request: one failed poll becomes a
   *    value and the interval keeps ticking. Outside, the first blip would end polling
   *    forever - a bug that only shows up in production at 3am.
   *  - `scan` carries the last good data so the table never blanks on a failed poll.
   */
  readonly orders$: Observable<OrderPoll> = this.paused$.pipe(
    startWith(false),
    switchMap((paused) => (paused ? EMPTY : timer(0, 5000))),
    exhaustMap(() =>
      this.orderReader.all().pipe(
        retryWithBackoff({ count: 1, baseMs: 300 }),
        map((orders): OrderPoll => ({ orders, lastError: null, polledAt: Date.now() })),
        catchError((err: unknown) =>
          of({ orders: null, lastError: toShopApiError(err).message, polledAt: Date.now() }),
        ),
      ),
    ),
    scan(
      (prev: OrderPoll, next: { orders: readonly Order[] | null; lastError: string | null; polledAt: number }): OrderPoll => ({
        orders: next.orders ?? prev.orders,
        lastError: next.lastError,
        polledAt: next.polledAt,
      }),
      { orders: [], lastError: null, polledAt: 0 },
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  /**
   * SCENARIO 12 - DIFFING SNAPSHOTS INTO EVENTS:
   *  The API only returns current state. `pairwise` gives (previous, current) so we can
   *  derive "order 7 moved Shipped -> Delivered" - turning polling into an event stream.
   *  `concatMap` keeps changes in ORDER (mergeMap would interleave batches); `scan` keeps
   *  only the latest 8 for the activity feed.
   */
  readonly statusChanges$: Observable<StatusChange[]> = this.orders$.pipe(
    pairwise(),
    concatMap(([prev, cur]) => {
      const before = new Map(prev.orders.map((o) => [o._id, o.status]));
      return from(cur.orders).pipe(
        mergeMap((o) => {
          const old = before.get(o._id);
          return old && old !== o.status
            ? of<StatusChange>({ orderId: o._id, from: old, to: o.status, at: cur.polledAt })
            : EMPTY;
        }),
      );
    }),
    scan((feed, change) => [change, ...feed].slice(0, 8), [] as StatusChange[]),
    startWith([] as StatusChange[]),
  );

  /** Revenue grouped by status: groupBy -> reduce per group -> toArray. */
  readonly revenue$: Observable<RevenueRow[]> = this.orders$.pipe(
    switchMap((poll) =>
      from(poll.orders).pipe(
        groupBy((o) => o.status),
        mergeMap((group$) =>
          group$.pipe(
            reduce((acc, o) => ({ orders: acc.orders + 1, revenue: acc.revenue + o.totalAmount }), { orders: 0, revenue: 0 }),
            map((r): RevenueRow => ({ status: group$.key, orders: r.orders, revenue: Math.round(r.revenue * 100) / 100 })),
          ),
        ),
        toArray(),
        map((rows) => rows.sort((a, b) => b.revenue - a.revenue)),
      ),
    ),
  );

  /**
   * SCENARIO 13 - EVENTS PER WINDOW:
   *  `bufferTime(2000)` collects everything emitted in each 2s window into an array, so a
   *  firehose becomes one number per window (sales/min style metric). It emits an EMPTY
   *  array for quiet windows too - which is what makes the chart drop to zero instead of
   *  freezing on the last value.
   */
  readonly throughput$: Observable<number[]> = this.feed.updates$.pipe(
    bufferTime(2000),
    map((batch) => batch.filter((u) => u.delta < 0).length),
    scan((series, n) => [...series, n].slice(-20), [] as number[]),
    startWith([] as number[]),
  );

  /**
   * SCENARIO 14 - withLatestFrom vs combineLatest:
   *  The alert stream is the DRIVER; product names are just lookup data. `withLatestFrom`
   *  emits only when the driver emits and never triggers on the lookup. combineLatest
   *  would re-emit every old alert each time the catalogue refreshed.
   */
  readonly alertFeed$: Observable<Array<{ title: string; qty: number; at: number }>> = this.stock.alerts$.pipe(
    withLatestFrom(this.catalog.products$),
    map(([alerts, products]) => {
      const titles = new Map(products.map((p) => [p._id, p.title]));
      return alerts.map((a) => ({ title: titles.get(a.productId) ?? `#${a.productId}`, qty: a.qty, at: a.at }));
    }),
  );

  /**
   * SCENARIO 15 - CUSTOMER 360 (dependent fan-out with bounded concurrency):
   *  1. forkJoin users + orders (independent, both finite)
   *  2. orders contain product ids like 101-128 that DO NOT EXIST in /products (404!).
   *  3. `mergeMap(fn, 3)`: resolve at most 3 products at once (don't open 40 sockets),
   *     and `catchError` PER ITEM so one 404 yields `title: null` instead of failing the
   *     whole profile. `toArray` waits for all, then the profile is assembled.
   *  Real life: N+1 lookups against a service that rate-limits you.
   */
  customer360(userId: number): Observable<Customer360 | null> {
    return forkJoin({ users: this.reference.users$, orders: this.orderReader.all() }).pipe(
      switchMap(({ users, orders }) => {
        const user = users.find((u) => u._id === userId);
        if (!user) return of(null);
        const mine = orders.filter((o) => o.userId === userId);
        const lines = mine.flatMap((o) => o.items);

        return from(lines).pipe(
          mergeMap(
            (line) =>
              this.catalogReader.product(line.productId).pipe(
                map((p: Product) => ({ productId: line.productId, title: p.title as string | null, quantity: line.quantity })),
                catchError(() => of({ productId: line.productId, title: null, quantity: line.quantity })),
              ),
            3,
          ),
          toArray(),
          map(
            (items): Customer360 => ({
              user,
              orders: mine,
              lifetimeValue: Math.round(mine.reduce((s, o) => s + o.totalAmount, 0) * 100) / 100,
              items,
            }),
          ),
        );
      }),
    );
  }
}
