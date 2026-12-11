import { Injectable, inject } from '@angular/core';
import {
  Observable,
  auditTime,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  from,
  groupBy,
  map,
  mergeMap,
  reduce,
  startWith,
  toArray,
} from 'rxjs';
import { Product } from '../domain/models';
import { discountPct } from '../domain/pricing';
import { LoadState } from '../rx/operators';
import { ProductCatalog } from './product-catalog.service';
import { StockLevels } from './stock-levels.service';

export type SortKey = 'featured' | 'priceAsc' | 'priceDesc' | 'discount' | 'rating';

export interface CatalogQueryInput {
  readonly term$: Observable<string>;
  readonly category$: Observable<string>;
  readonly sort$: Observable<SortKey>;
  readonly inStockOnly$: Observable<boolean>;
}

export interface Facet {
  readonly category: string;
  readonly count: number;
}

export interface CatalogView {
  readonly status: 'loading' | 'error' | 'ready';
  readonly message?: string;
  readonly items: readonly Product[];
  readonly facets: readonly Facet[];
}

const SORTERS: Record<SortKey, (a: Product, b: Product) => number> = {
  featured: (a, b) => a._id - b._id,
  priceAsc: (a, b) => a.discountedPrice - b.discountedPrice,
  priceDesc: (a, b) => b.discountedPrice - a.discountedPrice,
  discount: (a, b) => discountPct(b) - discountPct(a),
  rating: (a, b) => b.rating - a.rating,
};

/**
 * SCENARIO 9 - THE FACETED SEARCH PAGE (combineLatest + friends, all in one):
 *
 *  - term$     -> debounceTime + distinctUntilChanged: don't recompute on every keystroke,
 *                 and don't recompute if the user types "a" then deletes back to "".
 *                 Dropdowns/checkboxes are NOT debounced: clicks should feel instant.
 *                 (Debounce only the noisy input, never the whole combined stream.)
 *  - startWith -> combineLatest emits NOTHING until every source has emitted once. Each
 *                 filter gets a seed value so the page renders before the user touches it.
 *  - levels$   -> a 350ms websocket firehose feeding a heavy grid. `auditTime(1000)`
 *                 re-renders at most once a second with the LATEST value. Pick the
 *                 limiter by intent: debounce = wait for quiet, throttle = leading edge,
 *                 audit = trailing edge at a steady cadence, sample = poll on a signal.
 *  - facets    -> groupBy + mergeMap(reduce) + toArray builds "Category (count)" from a
 *                 flat list WITHOUT imperative loops. Facet counts ignore the category
 *                 filter itself (otherwise picking "men" would make "women" show 0).
 */
@Injectable()
export class CatalogQuery {
  private readonly catalog = inject(ProductCatalog);
  private readonly stock = inject(StockLevels);

  view$(input: CatalogQueryInput): Observable<CatalogView> {
    const term$ = input.term$.pipe(
      debounceTime(250),
      map((t) => t.trim().toLowerCase()),
      distinctUntilChanged(),
      startWith(''),
    );
    const liveStock$ = this.stock.levels$.pipe(auditTime(1000), startWith(new Map<number, number>()));

    return combineLatest([
      this.catalog.state$,
      term$,
      input.category$.pipe(startWith('all')),
      input.sort$.pipe(startWith<SortKey>('featured')),
      input.inStockOnly$.pipe(startWith(false)),
      liveStock$,
    ]).pipe(
      mergeMap(([state, term, category, sort, inStockOnly, levels]) =>
        this.project(state, term, category, sort, inStockOnly, levels),
      ),
    );
  }

  private project(
    state: LoadState<Product[]>,
    term: string,
    category: string,
    sort: SortKey,
    inStockOnly: boolean,
    levels: ReadonlyMap<number, number>,
  ): Observable<CatalogView> {
    if (state.status !== 'ready') {
      return from([
        {
          status: state.status,
          message: state.status === 'error' ? state.message : undefined,
          items: [],
          facets: [],
        } satisfies CatalogView,
      ]);
    }

    const live = state.data.map((p) => ({ ...p, stock: levels.get(p._id) ?? p.stock }));
    const matchesTerm = (p: Product) =>
      !term || `${p.title} ${p.brand} ${p.type}`.toLowerCase().includes(term);
    const base = live.filter((p) => matchesTerm(p) && (!inStockOnly || p.stock > 0));

    const items = base
      .filter((p) => category === 'all' || p.category === category)
      .sort(SORTERS[sort]);

    return from(base).pipe(
      groupBy((p) => p.category),
      mergeMap((group$) => group$.pipe(reduce((n) => n + 1, 0), map((count): Facet => ({ category: group$.key, count })))),
      toArray(),
      map((facets): CatalogView => ({
        status: 'ready',
        items,
        facets: facets.sort((a, b) => b.count - a.count),
      })),
    );
  }
}
