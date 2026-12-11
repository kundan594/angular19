import { Provider } from '@angular/core';
import { Routes } from '@angular/router';
import { CartStore } from './application/cart.store';
import { CatalogQuery } from './application/catalog-query.service';
import { CheckoutSaga } from './application/checkout.saga';
import { OpsDashboard } from './application/ops-dashboard.service';
import { ProductCatalog } from './application/product-catalog.service';
import { ProductDetailFacade } from './application/product-detail.facade';
import { ReferenceData } from './application/reference-data.service';
import { StockLevels } from './application/stock-levels.service';
import {
  HttpCatalogReader,
  HttpCouponReader,
  HttpOrderReader,
  HttpPurchaseHistoryReader,
  HttpReviewReader,
  HttpUserReader,
} from './data/http-readers';
import {
  CatalogReader,
  CouponReader,
  OrderReader,
  OrderWriter,
  PaymentGateway,
  PurchaseHistoryReader,
  ReviewReader,
  StockFeed,
  UserReader,
} from './data/ports';
import {
  ChaosConfig,
  LiveSimulationOrderReader,
  SimulatedOrderWriter,
  SimulatedPaymentGateway,
  SimulatedStockFeed,
} from './data/simulated-adapters';

/**
 * COMPOSITION ROOT: the ONLY file that knows which concrete class backs which port.
 * Scoped to the /shop route => the whole feature (caches, cart, websocket) is created on
 * entry and garbage-collected on exit, and nothing leaks into other demos in this app.
 *
 * Testing a page = provide fakes for the ports here (or in TestBed); no HTTP mocking.
 */
export const SHOP_PROVIDERS: Provider[] = [
  // ports -> adapters
  { provide: CatalogReader, useClass: HttpCatalogReader },
  { provide: ReviewReader, useClass: HttpReviewReader },
  { provide: CouponReader, useClass: HttpCouponReader },
  { provide: UserReader, useClass: HttpUserReader },
  { provide: PurchaseHistoryReader, useClass: HttpPurchaseHistoryReader },
  HttpOrderReader,
  { provide: OrderReader, useClass: LiveSimulationOrderReader }, // decorator over HttpOrderReader
  { provide: PaymentGateway, useClass: SimulatedPaymentGateway },
  { provide: OrderWriter, useClass: SimulatedOrderWriter },
  { provide: StockFeed, useClass: SimulatedStockFeed },
  ChaosConfig,
  // application services
  ReferenceData,
  ProductCatalog,
  StockLevels,
  CatalogQuery,
  ProductDetailFacade,
  CartStore,
  CheckoutSaga,
  OpsDashboard,
];

export const SHOP_ROUTES: Routes = [
  {
    path: '',
    providers: SHOP_PROVIDERS,
    loadComponent: () => import('./ui/shop-shell.component').then((m) => m.ShopShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'catalog' },
      {
        path: 'catalog',
        title: 'Shop - Catalogue',
        loadComponent: () => import('./ui/catalog-page.component').then((m) => m.CatalogPageComponent),
      },
      {
        path: 'product/:id',
        title: 'Shop - Product',
        loadComponent: () => import('./ui/product-page.component').then((m) => m.ProductPageComponent),
      },
      {
        path: 'cart',
        title: 'Shop - Cart & Checkout',
        loadComponent: () => import('./ui/cart-page.component').then((m) => m.CartPageComponent),
      },
      {
        path: 'ops',
        title: 'Shop - Operations',
        loadComponent: () => import('./ui/ops-page.component').then((m) => m.OpsPageComponent),
      },
      {
        path: 'playbook',
        title: 'Shop - RxJS Playbook',
        loadComponent: () => import('./ui/playbook-page.component').then((m) => m.PlaybookPageComponent),
      },
    ],
  },
];
