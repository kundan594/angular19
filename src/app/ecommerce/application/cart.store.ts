import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, Subject, combineLatest, distinctUntilChanged, map, of, scan, shareReplay, startWith, switchMap } from 'rxjs';
import { Coupon, Product } from '../domain/models';
import { CartLine, CartSummary, priceCart } from '../domain/pricing';
import { ReferenceData } from './reference-data.service';
import { StockLevels } from './stock-levels.service';

/**
 * Actions are plain data. The reducer is a pure function => the whole cart is replayable
 * and testable without Angular (same idea as NgRx, ~40 lines, zero dependencies).
 */
export type CartAction =
  | { type: 'add'; product: Product }
  | { type: 'remove'; productId: number }
  | { type: 'setQty'; productId: number; quantity: number }
  | { type: 'clear' };

export function cartReducer(lines: readonly CartLine[], action: CartAction): readonly CartLine[] {
  switch (action.type) {
    case 'add': {
      const existing = lines.find((l) => l.product._id === action.product._id);
      return existing
        ? lines.map((l) => (l === existing ? { ...l, quantity: l.quantity + 1 } : l))
        : [...lines, { product: action.product, quantity: 1 }];
    }
    case 'setQty':
      return action.quantity <= 0
        ? lines.filter((l) => l.product._id !== action.productId)
        : lines.map((l) => (l.product._id === action.productId ? { ...l, quantity: action.quantity } : l));
    case 'remove':
      return lines.filter((l) => l.product._id !== action.productId);
    case 'clear':
      return [];
  }
}

export interface CartLineView extends CartLine {
  /** Live units left (REST snapshot + websocket deltas). */
  readonly available: number;
  readonly overStock: boolean;
}

export interface CartView {
  readonly lines: readonly CartLineView[];
  readonly summary: CartSummary;
  readonly couponCode: string | null;
  readonly blocked: boolean;
}

/**
 * SCENARIO 6 - "Cart = derived state from THREE independent async sources":
 *   user actions (scan), the coupon table (HTTP, cached) and live stock (websocket).
 *   `combineLatest` recomputes the view whenever ANY of them changes, so a flash sale
 *   that drops stock below the quantity in your cart flags the line without a click.
 *
 * SCENARIO 7 - "Applying a coupon code":
 *   `switchMap` on the code (typing a new code cancels the previous lookup) and the
 *   lookup reuses the cached coupons list - zero extra HTTP.
 *   `distinctUntilChanged` stops re-pricing when the same code is applied twice.
 */
@Injectable()
export class CartStore {
  private readonly reference = inject(ReferenceData);
  private readonly stock = inject(StockLevels);

  private readonly actions$ = new Subject<CartAction>();
  private readonly couponCode$ = new BehaviorSubject<string | null>(null);

  readonly lines$: Observable<readonly CartLine[]> = this.actions$.pipe(
    scan(cartReducer, [] as readonly CartLine[]),
    startWith([] as readonly CartLine[]),
    shareReplay({ bufferSize: 1, refCount: false }), // the cart must outlive any one page
  );

  private readonly coupon$: Observable<Coupon | null> = this.couponCode$.pipe(
    distinctUntilChanged(),
    switchMap((code) =>
      code
        ? this.reference.coupons$.pipe(
            map((all) => all.find((c) => c.code.toLowerCase() === code.toLowerCase()) ?? null),
          )
        : of(null),
    ),
  );

  readonly view$: Observable<CartView> = combineLatest([
    this.lines$,
    this.coupon$,
    this.couponCode$,
    this.stock.levels$,
  ]).pipe(
    map(([lines, coupon, couponCode, levels]) => {
      const views = lines.map((l): CartLineView => {
        const available = levels.get(l.product._id) ?? l.product.stock;
        return { ...l, available, overStock: l.quantity > available };
      });
      const summary = priceCart(lines, coupon);
      const unknown = couponCode && !coupon ? `${couponCode} is not a valid code` : null;
      return {
        lines: views,
        summary: unknown ? { ...summary, couponNote: unknown } : summary,
        couponCode,
        blocked: views.length === 0 || views.some((v) => v.overStock),
      };
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  /** Header badge: only the number, and only when it actually changes. */
  readonly count$: Observable<number> = this.lines$.pipe(
    map((lines) => lines.reduce((n, l) => n + l.quantity, 0)),
    distinctUntilChanged(),
  );

  dispatch(action: CartAction): void {
    this.actions$.next(action);
  }
  applyCoupon(code: string): void {
    this.couponCode$.next(code.trim() || null);
  }
}
