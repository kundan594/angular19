import { AsyncPipe, CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, exhaustMap, scan, startWith, tap } from 'rxjs';
import { CartStore, CartView } from '../application/cart.store';
import { CheckoutEvent, CheckoutSaga } from '../application/checkout.saga';
import { ChaosConfig } from '../data/simulated-adapters';

interface LogLine {
  readonly text: string;
  readonly css: 'ok' | 'warn' | 'bad' | '';
}

const describe = (e: CheckoutEvent): LogLine => {
  switch (e.type) {
    case 'charging': return { text: `charging card (attempt ${e.attempt})`, css: '' };
    case 'retrying': return { text: `transient failure "${e.reason}" -> backoff, retry #${e.attempt}`, css: 'warn' };
    case 'charged': return { text: `charged ${e.transactionId}`, css: 'ok' };
    case 'completed': return { text: `ORDER #${e.orderId} PLACED`, css: 'ok' };
    case 'refunding': return { text: `order write failed (${e.reason}) -> compensating refund`, css: 'warn' };
    case 'refunded': return { text: `refunded ${e.transactionId}; customer made whole`, css: 'ok' };
    case 'failed': return { text: `FAILED: ${e.reason}${e.needsManualReview ? ' [MANUAL REVIEW]' : ''}`, css: 'bad' };
  }
};

/**
 * Checkout trigger = `exhaustMap` over click events (scenario 8): while a saga is
 * running, extra clicks are IGNORED. That single operator choice is the double-charge
 * protection. `takeUntilDestroyed` is the modern replacement for the Subject+ngOnDestroy
 * boilerplate; navigating away mid-payment unsubscribes and aborts the saga.
 */
@Component({
  selector: 'app-cart-page',
  standalone: true,
  imports: [AsyncPipe, CurrencyPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './shop.css',
  template: `
    <p class="hint">
      Scenarios 6, 7, 8 &middot; cart = scan + combineLatest(coupons, live stock); checkout = saga with retry/backoff
      and refund compensation. Raise the failure rates and watch the log.
    </p>

    @if (cart.view$ | async; as v) {
      @if (v.lines.length === 0) {
        <div class="state">Your cart is empty.</div>
      } @else {
        <div class="panel">
          <table>
            <tr><th>Item</th><th>Price</th><th>Qty</th><th>Live stock</th><th></th></tr>
            @for (l of v.lines; track l.product._id) {
              <tr>
                <td>{{ l.product.title }}</td>
                <td>{{ l.product.discountedPrice | currency }}</td>
                <td>
                  <button class="ghost" (click)="setQty(l.product._id, l.quantity - 1)">-</button>
                  {{ l.quantity }}
                  <button class="ghost" (click)="setQty(l.product._id, l.quantity + 1)">+</button>
                </td>
                <td [class.out]="l.overStock">{{ l.available }}@if (l.overStock) { (not enough!) }</td>
                <td><button class="ghost" (click)="remove(l.product._id)">Remove</button></td>
              </tr>
            }
          </table>
        </div>
      }

      <div class="two">
        <div class="panel coupon">
          <h2>Coupon <small>try SAVE10, FLAT20, VIP20, SPRING10 (expired), NOPE</small></h2>
          <input #code placeholder="Code" (keyup.enter)="cart.applyCoupon(code.value)" />
          <button class="ghost" (click)="cart.applyCoupon(code.value)">Apply</button>
          @if (v.summary.couponNote) { <p class="muted">{{ v.summary.couponNote }}</p> }
        </div>

        <div class="panel">
          <h2>Summary</h2>
          <table>
            <tr><td>Subtotal</td><td>{{ v.summary.subtotal | currency }}</td></tr>
            <tr><td>Discount</td><td>-{{ v.summary.discount | currency }}</td></tr>
            <tr><td>Shipping</td><td>{{ v.summary.shipping | currency }}</td></tr>
            <tr><th>Total</th><th>{{ v.summary.total | currency }}</th></tr>
          </table>
          <p class="row">
            <button class="primary" [disabled]="v.blocked || busy()" (click)="checkout$.next(v)">
              {{ busy() ? 'Processing...' : 'Pay now' }}
            </button>
            <span class="muted">Click it repeatedly while busy - exhaustMap ignores the extras.</span>
          </p>
        </div>
      </div>
    }

    <div class="panel">
      <h2>Chaos <small>make the simulated provider unreliable</small></h2>
      <label>Payment failure {{ (chaos.paymentFailureRate * 100).toFixed(0) }}%
        <input type="range" min="0" max="1" step="0.05" [(ngModel)]="chaos.paymentFailureRate" /></label>
      <label style="margin-left: 1rem">Order-write failure {{ (chaos.orderFailureRate * 100).toFixed(0) }}%
        <input type="range" min="0" max="1" step="0.05" [(ngModel)]="chaos.orderFailureRate" /></label>
    </div>

    <div class="panel">
      <h2>Saga log</h2>
      <div class="log">
        @for (line of log$ | async; track $index) { <div [class]="line.css">{{ line.text }}</div> }
        @empty { <div>Nothing yet.</div> }
      </div>
    </div>
  `,
})
export class CartPageComponent {
  protected readonly cart = inject(CartStore);
  protected readonly chaos = inject(ChaosConfig);
  private readonly saga = inject(CheckoutSaga);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly busy = signal(false);
  protected readonly checkout$ = new Subject<CartView>();

  /** One idempotency key per CHECKOUT ATTEMPT, shared by all retries of that attempt. */
  private newKey = () => crypto.randomUUID();

  protected readonly log$ = this.checkout$.pipe(
    exhaustMap((view) => {
      this.busy.set(true);
      return this.saga
        .run({
          idempotencyKey: this.newKey(),
          total: view.summary.total,
          lines: view.lines.map((l) => ({
            productId: l.product._id,
            quantity: l.quantity,
            unitPrice: l.product.discountedPrice,
          })),
        })
        .pipe(
          tap({
            next: (e) => {
              if (e.type === 'completed') this.cart.dispatch({ type: 'clear' });
            },
            finalize: () => this.busy.set(false),
          }),
        );
    }),
    scan((lines, e) => [...lines, describe(e)], [] as LogLine[]),
    startWith([] as LogLine[]),
  );

  constructor() {
    // The log pipeline is consumed by the template (async pipe); nothing else to subscribe.
    this.destroyRef.onDestroy(() => this.checkout$.complete());
  }

  protected setQty(productId: number, quantity: number): void {
    this.cart.dispatch({ type: 'setQty', productId, quantity });
  }
  protected remove(productId: number): void {
    this.cart.dispatch({ type: 'remove', productId });
  }
}
