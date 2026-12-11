import {
  MonoTypeOperatorFunction,
  Observable,
  OperatorFunction,
  catchError,
  defer,
  map,
  of,
  race,
  retry,
  shareReplay,
  startWith,
  switchMap,
  throwError,
  timer,
} from 'rxjs';
import { toShopApiError } from '../domain/shop-error';

/**
 * CUSTOM OPERATORS - the senior-level way to stop copy/pasting the same
 * pipe(...) block in every service. Each operator has ONE job (SRP) and is a
 * pure function of its input stream, so it is trivially marble-testable.
 */

/* ------------------------------------------------------------------ */
/* 1. withLoadState: turn "a stream that may fail" into "a stream of    */
/*    UI states that NEVER fails".                                      */
/* ------------------------------------------------------------------ */
export type LoadState<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: T }
  | { readonly status: 'error'; readonly message: string };

/**
 * WHY: if a stream errors it is DEAD - combineLatest/forkJoin will tear down every
 * sibling with it. Converting the error into a value keeps each section of a page an
 * independent "failure domain": reviews can fail while the product still renders.
 *
 * Operator order matters: map -> startWith -> catchError.
 *   - startWith emits `loading` synchronously, so combineLatest of N sections has a
 *     value immediately (no blank page waiting for the slowest request).
 *   - catchError is LAST so it also catches errors thrown by `map`.
 */
export function withLoadState<T>(): OperatorFunction<T, LoadState<T>> {
  return (source) =>
    source.pipe(
      map((data): LoadState<T> => ({ status: 'ready', data })),
      startWith<LoadState<T>>({ status: 'loading' }),
      catchError((err: unknown) =>
        of<LoadState<T>>({ status: 'error', message: toShopApiError(err).message }),
      ),
    );
}

/* ------------------------------------------------------------------ */
/* 2. retryWithBackoff: exponential backoff + jitter                    */
/* ------------------------------------------------------------------ */
export interface BackoffOptions {
  readonly count: number;
  readonly baseMs: number;
  readonly maxMs?: number;
  /** Return false to fail fast (e.g. 4xx). */
  readonly retryIf?: (err: unknown) => boolean;
  /** Side-channel for UI ("retrying, attempt 2..."). Keep it side-effect only. */
  readonly onRetry?: (attempt: number, err: unknown) => void;
}

/**
 * WHY jitter: when a backend blips, 10k clients retrying at exactly 300ms/600ms/1200ms
 * hit it in synchronized waves ("thundering herd") and keep it down. Randomising the
 * delay spreads them out.
 *
 * RxJS 7 `retry({ delay })` re-subscribes to the SOURCE, so the source must be cold
 * (HttpClient is) or wrapped in `defer`.
 */
export function retryWithBackoff<T>(opts: BackoffOptions): MonoTypeOperatorFunction<T> {
  return retry<T>({
    count: opts.count,
    delay: (err: unknown, attempt: number) => {
      if (opts.retryIf && !opts.retryIf(err)) return throwError(() => err);
      opts.onRetry?.(attempt, err);
      const exp = Math.min(opts.baseMs * 2 ** (attempt - 1), opts.maxMs ?? 5_000);
      return timer(exp + Math.random() * exp * 0.3);
    },
  });
}

/* ------------------------------------------------------------------ */
/* 3. hedged: "hedged request" to cut tail latency                      */
/* ------------------------------------------------------------------ */
/**
 * Fire the request; if it has not answered within `afterMs`, fire a SECOND identical
 * request and take whichever answers first. `race` unsubscribes the loser, which makes
 * HttpClient abort the in-flight XHR - so the extra cost is only paid on slow requests.
 *
 * ONLY use for idempotent reads (GET). Never hedge a payment.
 * Note: `race` settles on the first NOTIFICATION, so a fast error wins too - that is
 * deliberate; fast failures are handled by retryWithBackoff, hedging targets *slow* ones.
 */
export function hedged<T>(factory: () => Observable<T>, afterMs: number): Observable<T> {
  return race(
    defer(factory),
    timer(afterMs).pipe(switchMap(() => defer(factory))),
  );
}

/* ------------------------------------------------------------------ */
/* 4. switchMapReady: dependent loading sections                        */
/* ------------------------------------------------------------------ */
/**
 * "Related products" can only load once the product is known. Plain
 * `filter(ready) + switchMap` would leave the dependent section spinning FOREVER if the
 * parent failed. This operator forwards loading/error states untouched and only runs
 * `project` for a ready parent, so failure propagates down the dependency chain.
 */
export function switchMapReady<A, B>(
  project: (data: A) => Observable<LoadState<B>>,
): OperatorFunction<LoadState<A>, LoadState<B>> {
  return switchMap((s: LoadState<A>) => (s.status === 'ready' ? project(s.data) : of(s)));
}

/* ------------------------------------------------------------------ */
/* 5. ttlCached: a cache with an expiry date                            */
/* ------------------------------------------------------------------ */
/**
 * GOTCHA worth remembering: `shareReplay({ windowTime })` is NOT a TTL cache. An HTTP
 * source COMPLETES, and shareReplay (resetOnComplete: false) never re-subscribes to a
 * completed source - after the window passes, new subscribers get an EMPTY completed
 * stream. So the expiry has to be managed by hand: rebuild the shared pipeline when stale.
 *
 * `defer` makes the freshness check happen per SUBSCRIPTION, not once at construction.
 */
export function ttlCached<T>(
  ttlMs: number,
  source: () => Observable<T>,
): { readonly stream$: Observable<T>; invalidate(): void } {
  let cached$: Observable<T> | null = null;
  let createdAt = 0;
  return {
    stream$: defer(() => {
      if (!cached$ || Date.now() - createdAt > ttlMs) {
        createdAt = Date.now();
        // refCount:false keeps the value alive while nobody is subscribed (page changes).
        cached$ = source().pipe(shareReplay({ bufferSize: 1, refCount: false }));
      }
      return cached$;
    }),
    invalidate: () => {
      cached$ = null;
    },
  };
}
