import { Coupon, Product } from './models';

/**
 * Pure pricing rules.
 *
 * SOLID: Single Responsibility - no Angular, no RxJS, no HTTP. Because it is a set of
 * pure functions it is trivially unit-testable and reusable from the cart store,
 * the checkout saga and the RxJS lab alike.
 */

export interface CartLine {
  product: Product;
  quantity: number;
}

export interface CartSummary {
  itemCount: number;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  couponNote: string | null;
}

export const FREE_SHIPPING_THRESHOLD = 100;
export const FLAT_SHIPPING = 9.99;

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/** % saved versus the old price, used for the "discount" sort and badges. */
export const discountPct = (p: Product): number => {
  const old = Number(p.oldPrice);
  return old > 0 ? Math.round(((old - p.discountedPrice) / old) * 100) : 0;
};

export function evaluateCoupon(
  subtotal: number,
  coupon: Coupon | null,
): { discount: number; note: string | null } {
  if (!coupon) return { discount: 0, note: null };
  // The mock data's expiry dates are all in the past, so eligibility relies on `status`.
  if (coupon.status !== 'Active') return { discount: 0, note: `${coupon.code} is expired` };
  if (subtotal < coupon.minOrderAmount) {
    return { discount: 0, note: `${coupon.code} needs a minimum order of $${coupon.minOrderAmount}` };
  }
  const raw =
    coupon.discountType === 'Percentage' ? (subtotal * coupon.discountValue) / 100 : coupon.discountValue;
  return { discount: round2(Math.min(raw, subtotal)), note: `${coupon.code} applied` };
}

export function priceCart(lines: readonly CartLine[], coupon: Coupon | null): CartSummary {
  const subtotal = round2(lines.reduce((sum, l) => sum + l.product.discountedPrice * l.quantity, 0));
  const { discount, note } = evaluateCoupon(subtotal, coupon);
  const afterDiscount = subtotal - discount;
  const shipping = lines.length === 0 || afterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING;
  return {
    itemCount: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal,
    discount,
    shipping,
    total: round2(afterDiscount + shipping),
    couponNote: note,
  };
}
