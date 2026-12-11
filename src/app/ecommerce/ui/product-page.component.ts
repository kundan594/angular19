import { AsyncPipe, CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CartStore } from '../application/cart.store';
import { ProductDetailFacade } from '../application/product-detail.facade';
import { Product } from '../domain/models';
import { discountPct } from '../domain/pricing';

/**
 * `paramMap` is itself an Observable - the router REUSES this component instance when
 * only :id changes (product 3 -> 4), so reading `snapshot` would show stale data. The
 * facade's switchMap then cancels the previous product's requests (scenario 10).
 */
@Component({
  selector: 'app-product-page',
  standalone: true,
  imports: [AsyncPipe, CurrencyPipe, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './shop.css',
  template: `
    <p class="hint">
      Scenario 10 &middot; four sections, four failure domains. Try
      <a [routerLink]="['../999']">product 999</a> (404): the page still renders its other sections.
    </p>
    <a [routerLink]="['../../catalog']">&larr; Back</a>

    @if (view$ | async; as v) {
      <div class="panel">
        @switch (v.product.status) {
          @case ('loading') { <div class="state">Loading product...</div> }
          @case ('error') { <div class="state error">{{ v.product.message }}</div> }
          @case ('ready') {
            <div class="row" style="align-items: flex-start">
              <img [src]="v.product.data.image" [alt]="v.product.data.title" style="width: 280px; border-radius: 8px" />
              <div>
                <h2>{{ v.product.data.title }}</h2>
                <p class="muted">{{ v.product.data.brand }} &middot; {{ v.product.data.category }} / {{ v.product.data.type }}</p>
                <p>{{ v.product.data.description }}</p>
                <p class="price">
                  {{ v.product.data.discountedPrice | currency }}
                  <span class="old">{{ +v.product.data.oldPrice | currency }}</span>
                  <span class="off">-{{ pct(v.product.data) }}%</span>
                </p>
                <p class="muted">Sizes: {{ v.product.data.size.join(', ') }}</p>
                <button class="primary" (click)="add(v.product.data)">Add to cart</button>
              </div>
            </div>
          }
        }
      </div>

      <div class="two">
        <div class="panel">
          <h2>Reviews</h2>
          @switch (v.reviews.status) {
            @case ('loading') { <div class="state">Loading reviews + authors (forkJoin)...</div> }
            @case ('error') { <div class="state error">{{ v.reviews.message }}</div> }
            @case ('ready') {
              @if (v.reviews.data.reviews.length) {
                <p class="muted">Average {{ v.reviews.data.average.toFixed(1) }} / 5</p>
                @for (r of v.reviews.data.reviews; track r._id) {
                  <p><b>{{ r.author }}</b> &middot; {{ r.rating }}/5 &middot; <span class="muted">{{ r.createdAt | date: 'mediumDate' }}</span><br />{{ r.comment }}</p>
                }
              } @else { <div class="state">No reviews yet for this product.</div> }
            }
          }
        </div>

        <div class="panel">
          <h2>Related <small>depends on product (switchMapReady)</small></h2>
          @switch (v.related.status) {
            @case ('loading') { <div class="state">Loading...</div> }
            @case ('error') { <div class="state error">{{ v.related.message }}</div> }
            @case ('ready') {
              @for (p of v.related.data; track p._id) {
                <p><a [routerLink]="['../', p._id]">{{ p.title }}</a> <span class="muted">{{ p.discountedPrice | currency }}</span></p>
              } @empty { <div class="state">Nothing related.</div> }
            }
          }
          <h2 style="margin-top: 1rem">Frequently bought together <small>groupBy over /cart history</small></h2>
          @switch (v.bundle.status) {
            @case ('loading') { <div class="state">Analysing baskets...</div> }
            @case ('error') { <div class="state error">{{ v.bundle.message }}</div> }
            @case ('ready') {
              @for (p of v.bundle.data; track p._id) {
                <p><a [routerLink]="['../', p._id]">{{ p.title }}</a></p>
              } @empty { <div class="state">No co-purchase data for this product.</div> }
            }
          }
        </div>
      </div>
    }
  `,
})
export class ProductPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly cart = inject(CartStore);

  protected readonly view$ = inject(ProductDetailFacade).view$(
    this.route.paramMap.pipe(map((p) => Number(p.get('id')))),
  );
  protected readonly pct = discountPct;

  protected add(product: Product): void {
    this.cart.dispatch({ type: 'add', product });
  }
}
