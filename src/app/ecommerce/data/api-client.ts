import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError, timeout } from 'rxjs';
import { isTransient, toShopApiError } from '../domain/shop-error';
import { retryWithBackoff } from '../rx/operators';
import { SHOP_API_URL } from './shop-api.config';

const REQUEST_TIMEOUT_MS = 8_000;

/**
 * Single choke-point for transport policy (SRP): timeout, retry, error normalisation.
 * Readers above it only know URLs and DTOs; they never repeat resilience logic (DRY/OCP).
 */
@Injectable({ providedIn: 'root' })
export class ShopApiClient {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(SHOP_API_URL);

  get<T>(path: string, params?: Record<string, string | number | boolean>): Observable<T> {
    return this.http.get<T>(`${this.baseUrl}/${path}`, { params }).pipe(
      // Order matters: timeout is INSIDE retry, so every attempt gets its own deadline.
      timeout(REQUEST_TIMEOUT_MS),
      retryWithBackoff({ count: 2, baseMs: 300, retryIf: isTransient }),
      // Normalise LAST so consumers see exactly one error type.
      catchError((err: unknown) => throwError(() => toShopApiError(err))),
    );
  }
}
