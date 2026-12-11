import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CartStore } from '../application/cart.store';

/**
 * Presentation shell. Thin on purpose (SRP): layout + navigation + a cart badge.
 * The badge reads `count$`, which is `distinctUntilChanged` - the shell re-renders only
 * when the NUMBER changes, not on every cart emission.
 */
@Component({
  selector: 'app-shop-shell',
  standalone: true,
  imports: [AsyncPipe, RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './shop.css',
  template: `
    <div class="shop">
      <nav class="shop-nav">
        <a routerLink="catalog" routerLinkActive="active">Catalogue</a>
        <a routerLink="cart" routerLinkActive="active">
          Cart @if ((cart.count$ | async); as n) { <span class="badge">{{ n }}</span> }
        </a>
        <a routerLink="ops" routerLinkActive="active">Operations</a>
        <a routerLink="playbook" routerLinkActive="active">RxJS Playbook</a>
        <span class="spacer"></span>
        <span class="muted">fakestoreapi.noksha.dev</span>
      </nav>
      <router-outlet />
    </div>
  `,
})
export class ShopShellComponent {
  protected readonly cart = inject(CartStore);
}
