import { Injectable, inject } from '@angular/core';
import { Observable, Subject, catchError, defer, finalize, map, merge, of, startWith, switchMap, tap, concat } from 'rxjs';
import { OrderDraft, OrderWriter, PaymentGateway } from '../data/ports';
import { isTransient, toShopApiError } from '../domain/shop-error';
import { retryWithBackoff } from '../rx/operators';

export type CheckoutEvent =
  | { type: 'charging'; attempt: number }
  | { type: 'retrying'; attempt: number; reason: string; inMs?: number }
  | { type: 'charged'; transactionId: string }
  | { type: 'completed'; orderId: number; transactionId: string }
  | { type: 'refunding'; transactionId: string; reason: string }
  | { type: 'refunded'; transactionId: string; reason: string }
  | { type: 'failed'; reason: string; needsManualReview: boolean };

/**
 * SCENARIO 8 - THE CHECKOUT SAGA (the one interviewers love):
 *
 *   charge card --retry w/ backoff--> place order --on failure--> refund (compensate)
 *
 * Distributed systems have no transactions, so you write the undo yourself:
 *
 *  1. IDEMPOTENCY KEY is created ONCE by the caller and reused by every retry. Without it
 *     a timeout on a charge that actually succeeded would double-charge the customer.
 *  2. Only TRANSIENT failures are retried (503/timeout). A declined card is final.
 *  3. If the order write fails AFTER money moved, retrying the write is not safe, so we
 *     COMPENSATE: refund. Refund failure => flag for manual review (never swallow it).
 *  4. Progress is a stream of events (not a Promise) so the UI shows each step live, and
 *     unsubscribing (navigating away) aborts the in-flight work.
 *
 * Trigger it from the UI with `exhaustMap`: a second click while the saga runs is IGNORED
 * (switchMap would cancel a payment mid-flight, mergeMap would charge twice).
 */
@Injectable()
export class CheckoutSaga {
  private readonly gateway = inject(PaymentGateway);
  private readonly orders = inject(OrderWriter);

  run(draft: OrderDraft): Observable<CheckoutEvent> {
    // `defer` => a fresh Subject per subscription; running the saga twice never shares state.
    return defer(() => {
      const retryNotes$ = new Subject<CheckoutEvent>();

      const main$: Observable<CheckoutEvent> = this.gateway.charge(draft.total, draft.idempotencyKey).pipe(
        retryWithBackoff({
          count: 3,
          baseMs: 400,
          retryIf: isTransient,
          onRetry: (attempt, err) =>
            retryNotes$.next({ type: 'retrying', attempt, reason: toShopApiError(err).message }),
        }),
        switchMap((transactionId) =>
          // concat => 'charged' is emitted BEFORE the order write begins.
          concat(
            of<CheckoutEvent>({ type: 'charged', transactionId }),
            this.orders.place(draft).pipe(
              map((o): CheckoutEvent => ({ type: 'completed', orderId: o.orderId, transactionId })),
              catchError((err: unknown) => this.compensate(transactionId, toShopApiError(err).message)),
            ),
          ),
        ),
        startWith<CheckoutEvent>({ type: 'charging', attempt: 1 }),
        // Charge failed even after retries: nothing to undo, just report.
        catchError((err: unknown) =>
          of<CheckoutEvent>({ type: 'failed', reason: toShopApiError(err).message, needsManualReview: false }),
        ),
        // Complete the side-channel when the main flow ends/aborts, otherwise merge() hangs.
        finalize(() => retryNotes$.complete()),
      );

      return merge(retryNotes$, main$);
    });
  }

  private compensate(transactionId: string, reason: string): Observable<CheckoutEvent> {
    return concat(
      of<CheckoutEvent>({ type: 'refunding', transactionId, reason }),
      this.gateway.refund(transactionId).pipe(
        retryWithBackoff({ count: 3, baseMs: 300 }),
        map((): CheckoutEvent => ({ type: 'refunded', transactionId, reason })),
        catchError(() =>
          of<CheckoutEvent>({
            type: 'failed',
            reason: `Order failed AND refund failed (${transactionId})`,
            needsManualReview: true,
          }),
        ),
      ),
    );
  }
}
