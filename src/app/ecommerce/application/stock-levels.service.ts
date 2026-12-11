import { Injectable, inject } from '@angular/core';
import { Observable, filter, from, map, mergeMap, pairwise, scan, shareReplay, startWith, switchMap } from 'rxjs';
import { StockFeed, StockUpdate } from '../data/ports';
import { ProductCatalog } from './product-catalog.service';

export type StockMap = ReadonlyMap<number, number>;

export interface StockAlert {
  readonly productId: number;
  readonly qty: number;
  readonly at: number;
}

const LOW_STOCK = 5;

const applyUpdate = (acc: StockMap, u: StockUpdate): StockMap => {
  const current = acc.get(u.productId);
  if (current === undefined) return acc; // unknown id: ignore, keep the same reference
  const next = new Map(acc); // immutable update => cheap change detection downstream
  next.set(u.productId, Math.max(0, current + u.delta));
  return next;
};

/**
 * SCENARIO 4 - "Realtime stock from a websocket merged with a REST snapshot":
 *   REST gives the baseline, the socket gives deltas. `scan` folds deltas onto the
 *   snapshot, and `switchMap` re-seeds the whole fold whenever the catalogue reloads
 *   (a stale accumulator must never survive a fresh snapshot).
 *
 * SCENARIO 5 - "Alert only when stock CROSSES the threshold, not on every tick":
 *   `pairwise` gives (previous, current) so we can detect the transition 6 -> 5 and ignore
 *   5 -> 4 -> 3. A plain `filter(qty <= 5)` would spam an alert on every sale.
 */
@Injectable()
export class StockLevels {
  private readonly catalog = inject(ProductCatalog);
  private readonly feed = inject(StockFeed);

  readonly levels$: Observable<StockMap> = this.catalog.products$.pipe(
    switchMap((products) => {
      const seed: StockMap = new Map(products.map((p) => [p._id, p.stock]));
      return this.feed.updates$.pipe(scan(applyUpdate, seed), startWith(seed));
    }),
    // Several widgets read this; share ONE accumulator instead of N diverging ones.
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly alerts$: Observable<StockAlert[]> = this.levels$.pipe(
    pairwise(),
    mergeMap(([prev, cur]) =>
      from(cur).pipe(
        filter(([id, qty]) => qty <= LOW_STOCK && (prev.get(id) ?? Infinity) > LOW_STOCK),
        map(([productId, qty]): StockAlert => ({ productId, qty, at: Date.now() })),
      ),
    ),
    scan((recent, alert) => [alert, ...recent].slice(0, 6), [] as StockAlert[]),
    startWith([] as StockAlert[]),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
}
