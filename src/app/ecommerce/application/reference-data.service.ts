import { Injectable, inject } from '@angular/core';
import { CouponReader, PurchaseHistoryReader, ReviewReader, UserReader } from '../data/ports';
import { ttlCached } from '../rx/operators';

/**
 * Slow-changing reference data behind ONE caching policy (SRP).
 *
 * Readers know how to fetch; this class knows how long data stays fresh. Swapping the
 * policy (e.g. 30s TTL, or invalidate on websocket message) never touches a reader.
 *
 * SCENARIO 1 - "Four screens need the same /users call":
 *   product detail (review authors), customer 360, orders page, admin.
 *   Without a shared cache that is 4 requests per navigation. See `ttlCached` for the
 *   shareReplay + TTL trap this class works around.
 */
@Injectable()
export class ReferenceData {
  private static readonly TTL_MS = 5 * 60_000;

  private readonly usersReader = inject(UserReader);
  private readonly reviewsReader = inject(ReviewReader);
  private readonly couponsReader = inject(CouponReader);
  private readonly historyReader = inject(PurchaseHistoryReader);

  private readonly users = ttlCached(ReferenceData.TTL_MS, () => this.usersReader.all());
  private readonly reviews = ttlCached(ReferenceData.TTL_MS, () => this.reviewsReader.all());
  private readonly coupons = ttlCached(ReferenceData.TTL_MS, () => this.couponsReader.all());
  private readonly history = ttlCached(ReferenceData.TTL_MS, () => this.historyReader.carts());

  readonly users$ = this.users.stream$;
  readonly reviews$ = this.reviews.stream$;
  readonly coupons$ = this.coupons.stream$;
  readonly history$ = this.history.stream$;

  invalidateAll(): void {
    this.users.invalidate();
    this.reviews.invalidate();
    this.coupons.invalidate();
    this.history.invalidate();
  }
}
