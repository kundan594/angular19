import { Injectable, inject } from '@angular/core';
import {
  Observable,
  combineLatest,
  distinctUntilChanged,
  filter,
  forkJoin,
  from,
  groupBy,
  map,
  mergeMap,
  reduce,
  shareReplay,
  switchMap,
  toArray,
} from 'rxjs';
import { CatalogReader } from '../data/ports';
import { HistoricCart, Product, Review, User } from '../domain/models';
import { LoadState, switchMapReady, withLoadState } from '../rx/operators';
import { ProductCatalog } from './product-catalog.service';
import { ReferenceData } from './reference-data.service';

export interface ReviewView extends Review {
  readonly author: string;
}

export interface ReviewSummary {
  readonly reviews: readonly ReviewView[];
  readonly average: number;
}

export interface ProductDetailView {
  readonly product: LoadState<Product>;
  readonly reviews: LoadState<ReviewSummary>;
  readonly related: LoadState<Product[]>;
  readonly bundle: LoadState<Product[]>;
}

/**
 * SCENARIO 10 - THE PRODUCT PAGE (independent failure domains):
 *
 *  Four sections, four data sources, and the page must still render if ONE fails:
 *    product  <- /products/:id            (404 for unknown ids)
 *    reviews  <- /reviews + /users        (join in memory, cached)
 *    related  <- depends on `product`     (needs its category)
 *    bundle   <- /cart history + catalogue ("frequently bought together")
 *
 *  Each section is wrapped in `withLoadState` => a stream of {loading|ready|error} that
 *  never errors, so `combineLatest` never tears the page down. Compare with `forkJoin`,
 *  which is all-or-nothing: one failed section would blank the whole page.
 *
 *  `switchMap` on the route id: navigating product 3 -> 4 mid-load CANCELS the old
 *  requests so a slow response for 3 can never overwrite the page for 4 (the classic
 *  "stale response wins" race).
 */
@Injectable()
export class ProductDetailFacade {
  private readonly reader = inject(CatalogReader);
  private readonly catalog = inject(ProductCatalog);
  private readonly reference = inject(ReferenceData);

  view$(id$: Observable<number>): Observable<ProductDetailView> {
    return id$.pipe(
      distinctUntilChanged(),
      switchMap((id) => {
        const product$ = this.reader.product(id).pipe(
          withLoadState(),
          // The 4 sections subscribe to this; share so product is fetched ONCE, not 3x.
          shareReplay({ bufferSize: 1, refCount: true }),
        );

        return combineLatest({
          product: product$,
          reviews: this.reviews$(id),
          related: product$.pipe(switchMapReady((p) => this.related$(p))),
          bundle: this.bundle$(id),
        });
      }),
    );
  }

  /**
   * forkJoin(reviews, users): both are one-shot HTTP calls that COMPLETE, and we need
   * BOTH to render an author name => forkJoin is exactly right. (It would be a BUG for a
   * stream that never completes, e.g. a websocket - it would never emit.)
   */
  private reviews$(productId: number): Observable<LoadState<ReviewSummary>> {
    return forkJoin({ reviews: this.reference.reviews$, users: this.reference.users$ }).pipe(
      map(({ reviews, users }) => {
        const names = new Map<number, string>(users.map((u: User) => [u._id, u.name]));
        const mine = reviews
          .filter((r) => r.productId === productId)
          .map((r): ReviewView => ({ ...r, author: names.get(r.userId) ?? 'Anonymous' }));
        const average = mine.length ? mine.reduce((s, r) => s + r.rating, 0) / mine.length : 0;
        return { reviews: mine, average };
      }),
      withLoadState(),
    );
  }

  private related$(product: Product): Observable<LoadState<Product[]>> {
    return this.catalog.loaded$.pipe(
      map((all) =>
        all
          .filter((p) => p.category === product.category && p._id !== product._id)
          .sort((a, b) => Math.abs(a.discountedPrice - product.discountedPrice) - Math.abs(b.discountedPrice - product.discountedPrice))
          .slice(0, 4),
      ),
      withLoadState(),
    );
  }

  /**
   * "Customers also bought" - market-basket analysis with operators only:
   *   carts containing X -> flatten their lines -> drop X -> groupBy product -> sum qty
   *   -> toArray -> top 3 -> hydrate ids into products with the catalogue.
   *
   * groupBy gotcha: every group$ MUST be consumed (here by reduce) or it leaks.
   */
  private bundle$(productId: number): Observable<LoadState<Product[]>> {
    const ranked$ = this.reference.history$.pipe(
      mergeMap((carts: HistoricCart[]) =>
        from(carts).pipe(
          filter((c) => c.products.some((l) => l.productId === productId)),
          mergeMap((c) => from(c.products)),
          filter((l) => l.productId !== productId),
          groupBy((l) => l.productId),
          mergeMap((group$) =>
            group$.pipe(
              reduce((qty, l) => qty + l.quantity, 0),
              map((qty) => ({ productId: group$.key, qty })),
            ),
          ),
          toArray(),
          map((rows) => rows.sort((a, b) => b.qty - a.qty).slice(0, 3).map((r) => r.productId)),
        ),
      ),
    );

    return forkJoin({ ids: ranked$, all: this.catalog.loaded$ }).pipe(
      map(({ ids, all }) => ids.map((id) => all.find((p) => p._id === id)).filter((p): p is Product => !!p)),
      withLoadState(),
    );
  }
}
