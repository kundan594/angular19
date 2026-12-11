import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of, share, switchMap, throwError, timer } from 'rxjs';
import { Order, OrderStatus } from '../domain/models';
import { ShopApiError } from '../domain/shop-error';
import { HttpOrderReader } from './http-readers';
import { OrderDraft, OrderReader, OrderWriter, PaymentGateway, StockFeed, StockUpdate } from './ports';

/**
 * Failure knobs for the simulated adapters. The Cart page binds sliders to this so you
 * can PRACTISE retry/compensation logic on demand instead of waiting for production.
 */
@Injectable()
export class ChaosConfig {
  paymentFailureRate = 0.35;
  orderFailureRate = 0.2;
}

/**
 * The mock backend has no write endpoints, so checkout talks to these simulated adapters.
 * Because the saga depends on the PORTS, swapping in a real gateway later changes ZERO
 * lines of business logic (Open/Closed + Dependency Inversion).
 */
@Injectable()
export class SimulatedPaymentGateway implements PaymentGateway {
  private readonly chaos = inject(ChaosConfig);

  charge(amount: number, idempotencyKey: string): Observable<string> {
    // `defer` => the coin is flipped again on EVERY (re)subscription, i.e. every retry.
    // Without it the random number would be computed once and every retry would repeat
    // the exact same outcome.
    return defer(() =>
      timer(700).pipe(
        switchMap(() =>
          Math.random() < this.chaos.paymentFailureRate
            ? throwError(() => new ShopApiError('Payment provider unavailable (503)', 503, true))
            : of(`txn_${idempotencyKey.slice(0, 8)}_${Math.round(amount * 100)}`),
        ),
      ),
    );
  }

  refund(_transactionId: string): Observable<void> {
    return of(undefined).pipe(delay(500));
  }
}

@Injectable()
export class SimulatedOrderWriter implements OrderWriter {
  private readonly chaos = inject(ChaosConfig);

  place(draft: OrderDraft): Observable<{ orderId: number }> {
    return defer(() =>
      timer(600).pipe(
        switchMap(() =>
          Math.random() < this.chaos.orderFailureRate
            ? // NOT transient on purpose: the money has already moved, so this is the
              // dangerous case that needs a compensating refund, not a blind retry.
              throwError(() => new ShopApiError('Order database rejected the write', 500, false))
            : of({ orderId: 1000 + (Math.abs(hash(draft.idempotencyKey)) % 9000) }),
        ),
      ),
    );
  }
}

/**
 * Pretend websocket: random sales + occasional restocks across the 30 catalogue ids.
 *
 * `share()` => ONE shared "connection" for every subscriber (stock levels, ops ticker,
 * throughput chart). Without it each subscriber would get its own independent random
 * timer and the screens would disagree. refCount semantics also close the "socket"
 * automatically when the last page unsubscribes.
 */
@Injectable()
export class SimulatedStockFeed implements StockFeed {
  readonly updates$: Observable<StockUpdate> = timer(0, 350).pipe(
    map(() => ({
      productId: 1 + Math.floor(Math.random() * 30),
      delta: Math.random() < 0.8 ? -(1 + Math.floor(Math.random() * 2)) : 5,
    })),
    share(),
  );
}

/**
 * DECORATOR PATTERN (Open/Closed): wraps the real HTTP reader and makes order statuses
 * progress over time, because the static mock backend never changes. Nothing that
 * consumes `OrderReader` knows or cares that this layer exists.
 */
@Injectable()
export class LiveSimulationOrderReader implements OrderReader {
  private static readonly FLOW: readonly OrderStatus[] = ['Pending', 'Processing', 'Shipped', 'Delivered'];
  private readonly inner = inject(HttpOrderReader);
  private readonly overrides = new Map<number, OrderStatus>();

  all(): Observable<Order[]> {
    return this.inner.all().pipe(
      map((orders) => {
        this.advanceOne(orders);
        return orders.map((o) => ({ ...o, status: this.overrides.get(o._id) ?? o.status }));
      }),
    );
  }

  private advanceOne(orders: Order[]): void {
    if (Math.random() > 0.7) return;
    const open = orders.filter((o) => (this.overrides.get(o._id) ?? o.status) !== 'Delivered');
    if (open.length === 0) return;
    const pick = open[Math.floor(Math.random() * open.length)];
    const current = this.overrides.get(pick._id) ?? pick.status;
    const next = LiveSimulationOrderReader.FLOW[LiveSimulationOrderReader.FLOW.indexOf(current) + 1];
    this.overrides.set(pick._id, next);
  }
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}
