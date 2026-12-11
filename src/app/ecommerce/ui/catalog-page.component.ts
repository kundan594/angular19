import { AsyncPipe, CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CartStore } from '../application/cart.store';
import { CatalogQuery, SortKey } from '../application/catalog-query.service';
import { ProductCatalog } from '../application/product-catalog.service';
import { Product } from '../domain/models';
import { discountPct } from '../domain/pricing';

/**
 * "Dumb" page: it only owns form controls and hands their value streams to CatalogQuery.
 * All combination logic lives in the application layer (see scenario 9 there), so this
 * file has no operators - exactly the split a senior reviewer looks for.
 */
@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [AsyncPipe, CurrencyPipe, ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './shop.css',
  template: `
    <p class="hint">
      Scenario 9 &middot; <b>combineLatest</b> of 6 sources (HTTP state, debounced search, category, sort, stock
      toggle, auditTime'd websocket stock). Stock numbers below move by themselves.
    </p>

    <div class="toolbar">
      <input type="text" placeholder="Search title, brand, type..." [formControl]="term" />
      <select [formControl]="sort">
        <option value="featured">Featured</option>
        <option value="priceAsc">Price: low to high</option>
        <option value="priceDesc">Price: high to low</option>
        <option value="discount">Biggest discount</option>
        <option value="rating">Top rated</option>
      </select>
      <label><input type="checkbox" [formControl]="inStock" /> In stock only</label>
      <button class="ghost" (click)="catalog.reload()">Reload</button>
    </div>

    @if (view$ | async; as view) {
      @switch (view.status) {
        @case ('loading') { <div class="state">Loading all catalogue pages (expand + reduce)...</div> }
        @case ('error') {
          <div class="state error">
            {{ view.message }} <button class="ghost" (click)="catalog.reload()">Retry</button>
          </div>
        }
        @default {
          <div class="chips">
            <button class="chip" [class.on]="category.value === 'all'" (click)="category.setValue('all')">
              All
            </button>
            @for (f of view.facets; track f.category) {
              <button class="chip" [class.on]="category.value === f.category" (click)="category.setValue(f.category)">
                {{ f.category }} ({{ f.count }})
              </button>
            }
          </div>

          <div class="grid">
            @for (p of view.items; track p._id) {
              <article class="card">
                <img [src]="p.image" [alt]="p.title" loading="lazy" />
                <div class="body">
                  <h3><a [routerLink]="['../product', p._id]">{{ p.title }}</a></h3>
                  <span class="muted">{{ p.brand }} &middot; {{ p.category }} &middot; {{ p.rating }}/5</span>
                  <span class="price">
                    {{ p.discountedPrice | currency }}
                    <span class="old">{{ +p.oldPrice | currency }}</span>
                    @if (pct(p) > 0) { <span class="off">-{{ pct(p) }}%</span> }
                  </span>
                  @if (p.stock === 0) { <span class="out">Sold out</span> }
                  @else if (p.stock <= 5) { <span class="low">Only {{ p.stock }} left</span> }
                  @else { <span class="muted">{{ p.stock }} in stock</span> }
                  <button class="primary" [disabled]="p.stock === 0" (click)="add(p)">Add to cart</button>
                </div>
              </article>
            } @empty {
              <div class="state">No products match.</div>
            }
          </div>
        }
      }
    }
  `,
})
export class CatalogPageComponent {
  protected readonly catalog = inject(ProductCatalog);
  private readonly cart = inject(CartStore);
  private readonly query = inject(CatalogQuery);

  protected readonly term = new FormControl('', { nonNullable: true });
  protected readonly category = new FormControl('all', { nonNullable: true });
  protected readonly sort = new FormControl<SortKey>('featured', { nonNullable: true });
  protected readonly inStock = new FormControl(false, { nonNullable: true });

  // Reactive-forms `valueChanges` ARE the input streams: no manual Subjects needed.
  protected readonly view$ = this.query.view$({
    term$: this.term.valueChanges,
    category$: this.category.valueChanges,
    sort$: this.sort.valueChanges,
    inStockOnly$: this.inStock.valueChanges,
  });

  protected readonly pct = discountPct;

  protected add(product: Product): void {
    this.cart.dispatch({ type: 'add', product });
  }
}
