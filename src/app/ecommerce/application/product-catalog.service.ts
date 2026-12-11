import { Injectable, inject } from '@angular/core';
import {
  EMPTY,
  Observable,
  Subject,
  expand,
  filter,
  map,
  mergeMap,
  of,
  reduce,
  shareReplay,
  startWith,
  switchMap,
  take,
  throwError,
} from 'rxjs';
import { CatalogReader } from '../data/ports';
import { Product } from '../domain/models';
import { ShopApiError } from '../domain/shop-error';
import { LoadState, ttlCached, withLoadState } from '../rx/operators';

/**
 * The single source of truth for "the whole catalogue".
 *
 * SCENARIO 2 - "Paginated API, but the UI needs ALL rows (filter/sort client side)":
 *   `expand` = recursion. Fetch page 1, then keep asking for page N+1 while the response
 *   says more exist; `reduce` folds every page into one array once expand completes.
 *   Use `expand` when the next request DEPENDS on the previous response (cursor / `next`
 *   link). If the page count is known up-front, `forkJoin(range)` or
 *   `mergeMap(page => ..., concurrency)` loads pages in parallel instead.
 *
 * SCENARIO 3 - "Reload button must not kill the page forever":
 *   An error that escapes a stream completes it. The error is therefore converted into a
 *   VALUE (`withLoadState`) INSIDE the switchMap, so the outer `reloads$` pipeline stays
 *   alive and the user can retry. Putting catchError on the OUTER pipe would stop the
 *   Reload button from ever working again. This is the most common production RxJS bug.
 */
@Injectable()
export class ProductCatalog {
  private readonly reader = inject(CatalogReader);
  private readonly cache = ttlCached(60_000, () => this.loadAllPages());
  private readonly reloads$ = new Subject<void>();

  readonly state$: Observable<LoadState<Product[]>> = this.reloads$.pipe(
    startWith(undefined),
    // switchMap: a second Reload cancels (aborts) the first one still in flight.
    switchMap(() => this.cache.stream$.pipe(withLoadState())),
    // refCount:true => if every page unsubscribes, the pipeline tears down (no leaks).
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  /** Ready data only. Never emits while loading/failed (use `state$` to render those). */
  readonly products$: Observable<Product[]> = this.state$.pipe(
    filter((s): s is Extract<LoadState<Product[]>, { status: 'ready' }> => s.status === 'ready'),
    map((s) => s.data),
  );

  /**
   * One-shot "give me the catalogue or fail" for streams that must COMPLETE (forkJoin).
   * First non-loading state wins; a failed catalogue becomes a real error so the
   * dependent section shows an error instead of spinning forever.
   */
  readonly loaded$: Observable<Product[]> = this.state$.pipe(
    filter((s) => s.status !== 'loading'),
    take(1),
    mergeMap((s) =>
      s.status === 'ready'
        ? of(s.data)
        : throwError(() => new ShopApiError(s.status === 'error' ? s.message : 'Catalogue unavailable', null, false)),
    ),
  );

  reload(): void {
    this.cache.invalidate();
    this.reloads$.next();
  }

  private loadAllPages(): Observable<Product[]> {
    return this.reader.products(1).pipe(
      expand((page) => (page.currentPage < page.totalPages ? this.reader.products(page.currentPage + 1) : EMPTY)),
      reduce((all, page) => all.concat(page.data), [] as Product[]),
    );
  }
}
