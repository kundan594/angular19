import { InjectionToken } from '@angular/core';

/** Base URL of the mock store backend. Override per environment / in tests. */
export const SHOP_API_URL = new InjectionToken<string>('SHOP_API_URL', {
  providedIn: 'root',
  factory: () => 'https://fakestoreapi.noksha.dev/api',
});
