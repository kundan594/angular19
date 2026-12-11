import { Observable } from 'rxjs';
import { Category, Coupon, HistoricCart, Order, Page, Product, Review, User } from '../domain/models';

/**
 * PORTS (Hexagonal architecture / Dependency Inversion).
 *
 * UI + application services depend ONLY on these abstract classes. Abstract classes
 * double as Angular DI tokens (no InjectionToken boilerplate) and keep the contract
 * independent from HttpClient, so tests can swap in a fake implementation.
 *
 * SOLID - Interface Segregation: one small port per aggregate instead of a fat
 * "ShopApi" God-interface. A component that only needs coupons never sees orders.
 */
export abstract class CatalogReader {
  abstract products(page: number): Observable<Page<Product>>;
  abstract product(id: number): Observable<Product>;
  abstract categories(): Observable<Category[]>;
}

export abstract class ReviewReader {
  abstract all(): Observable<Review[]>;
}

export abstract class OrderReader {
  abstract all(): Observable<Order[]>;
}

export abstract class CouponReader {
  abstract all(): Observable<Coupon[]>;
}

export abstract class UserReader {
  abstract all(): Observable<User[]>;
}

export abstract class PurchaseHistoryReader {
  abstract carts(): Observable<HistoricCart[]>;
}

/* ---- ports whose adapters are SIMULATED (the mock backend is read-only) ---- */

export interface OrderDraft {
  readonly idempotencyKey: string;
  readonly lines: ReadonlyArray<{ productId: number; quantity: number; unitPrice: number }>;
  readonly total: number;
}

export abstract class PaymentGateway {
  /** Returns a transaction id. May fail transiently. */
  abstract charge(amount: number, idempotencyKey: string): Observable<string>;
  /** Compensating action for a charge. Must emit exactly once. */
  abstract refund(transactionId: string): Observable<void>;
}

export abstract class OrderWriter {
  abstract place(draft: OrderDraft): Observable<{ orderId: number }>;
}

/** A realtime stock movement, as a websocket / SSE channel would push it. */
export interface StockUpdate {
  readonly productId: number;
  /** Negative = sold elsewhere, positive = restock. */
  readonly delta: number;
}

export abstract class StockFeed {
  abstract readonly updates$: Observable<StockUpdate>;
}
