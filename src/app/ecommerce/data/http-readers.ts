import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Category, Coupon, HistoricCart, ListResponse, Order, Page, Product, Review, User } from '../domain/models';
import { ShopApiClient } from './api-client';
import { CatalogReader, CouponReader, OrderReader, PurchaseHistoryReader, ReviewReader, UserReader } from './ports';

/**
 * ADAPTERS: the only place that knows the backend's envelope quirks.
 * `{ data: [...] }` is unwrapped here so the rest of the app sees clean domain types.
 */
const unwrap = <T>() => map((r: ListResponse<T>) => r.data);

@Injectable()
export class HttpCatalogReader implements CatalogReader {
  private readonly api = inject(ShopApiClient);

  products(page: number): Observable<Page<Product>> {
    return this.api.get<Page<Product>>('products', { page });
  }
  product(id: number): Observable<Product> {
    // Single resources are NOT wrapped in { data } - an inconsistency real APIs have.
    return this.api.get<Product>(`products/${id}`);
  }
  categories(): Observable<Category[]> {
    return this.api.get<ListResponse<Category>>('categories').pipe(unwrap());
  }
}

@Injectable()
export class HttpReviewReader implements ReviewReader {
  private readonly api = inject(ShopApiClient);
  all(): Observable<Review[]> {
    return this.api.get<ListResponse<Review>>('reviews').pipe(unwrap());
  }
}

@Injectable()
export class HttpOrderReader implements OrderReader {
  private readonly api = inject(ShopApiClient);
  all(): Observable<Order[]> {
    return this.api.get<ListResponse<Order>>('orders').pipe(unwrap());
  }
}

@Injectable()
export class HttpCouponReader implements CouponReader {
  private readonly api = inject(ShopApiClient);
  all(): Observable<Coupon[]> {
    return this.api.get<ListResponse<Coupon>>('coupons').pipe(unwrap());
  }
}

@Injectable()
export class HttpUserReader implements UserReader {
  private readonly api = inject(ShopApiClient);
  all(): Observable<User[]> {
    return this.api.get<ListResponse<User>>('users').pipe(unwrap());
  }
}

@Injectable()
export class HttpPurchaseHistoryReader implements PurchaseHistoryReader {
  private readonly api = inject(ShopApiClient);
  carts(): Observable<HistoricCart[]> {
    return this.api.get<ListResponse<HistoricCart>>('cart').pipe(unwrap());
  }
}
