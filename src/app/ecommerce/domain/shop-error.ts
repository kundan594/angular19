import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';

/**
 * One error type for the whole feature, so UI + operators never inspect raw
 * HttpErrorResponse objects (Dependency Inversion applied to error handling).
 * `retryable` is decided ONCE here, at the boundary, and consumed by retry operators.
 */
export class ShopApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'ShopApiError';
  }
}

/** Transient = worth retrying (network down, timeout, 5xx). 4xx will never get better. */
export function isTransient(err: unknown): boolean {
  if (err instanceof ShopApiError) return err.retryable;
  if (err instanceof TimeoutError) return true;
  return err instanceof HttpErrorResponse && (err.status === 0 || err.status >= 500);
}

export function toShopApiError(err: unknown): ShopApiError {
  if (err instanceof ShopApiError) return err;
  if (err instanceof TimeoutError) return new ShopApiError('The request timed out', null, true);
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return new ShopApiError('Network unreachable', 0, true);
    if (err.status === 404) return new ShopApiError('Not found (404)', 404, false);
    return new ShopApiError(`Server responded ${err.status}`, err.status, err.status >= 500);
  }
  return new ShopApiError(err instanceof Error ? err.message : 'Unexpected error', null, false);
}
