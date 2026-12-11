import { ChangeDetectionStrategy, Component } from '@angular/core';

interface Entry {
  readonly n: number;
  readonly title: string;
  readonly operators: string;
  readonly problem: string;
  readonly choice: string;
  readonly pitfall: string;
  readonly file: string;
}

const ENTRIES: readonly Entry[] = [
  { n: 1, title: 'Shared reference data with expiry', operators: 'shareReplay, defer', file: 'rx/operators.ts (ttlCached)',
    problem: 'Four screens need /users. Naive code makes four requests per navigation.',
    choice: 'Share one in-flight/replayed request, rebuild it when stale.',
    pitfall: 'shareReplay({windowTime}) is NOT a TTL cache: HTTP completes, and a completed shareReplay never re-subscribes, so after the window new subscribers get an empty stream.' },
  { n: 2, title: 'Load every page of a paginated API', operators: 'expand, reduce', file: 'application/product-catalog.service.ts',
    problem: 'The UI filters/sorts client side but the API pages its data.',
    choice: 'expand = recursion driven by the previous response; reduce folds pages once expand completes.',
    pitfall: 'expand without a terminating EMPTY recurses forever. If page count is known up front, prefer forkJoin/mergeMap with a concurrency limit.' },
  { n: 3, title: 'Error as a value, reload still works', operators: 'switchMap, catchError, startWith', file: 'rx/operators.ts (withLoadState)',
    problem: 'After one HTTP error the Reload button stops working.',
    choice: 'Catch INSIDE the inner observable and convert to a state value.',
    pitfall: 'catchError on the OUTER pipe completes the outer stream. #1 production RxJS bug.' },
  { n: 4, title: 'REST snapshot + websocket deltas', operators: 'scan, switchMap, share', file: 'application/stock-levels.service.ts',
    problem: 'Merge a baseline with a stream of increments.',
    choice: 'scan folds deltas onto a seed; switchMap re-seeds on every new snapshot.',
    pitfall: 'Forgetting to re-seed lets a stale accumulator outlive a fresh snapshot.' },
  { n: 5, title: 'Alert only on threshold crossing', operators: 'pairwise, mergeMap, scan', file: 'application/stock-levels.service.ts',
    problem: 'filter(qty <= 5) fires on every sale below 5.',
    choice: 'pairwise exposes (previous, current) so only the 6 -> 5 transition fires.',
    pitfall: 'pairwise emits nothing until the second value; seed with startWith if you need the first.' },
  { n: 6, title: 'Derived state from three async sources', operators: 'scan, combineLatest', file: 'application/cart.store.ts',
    problem: 'Cart view depends on user actions, coupons and live stock.',
    choice: 'Reducer via scan; combineLatest recomputes whenever any source changes.',
    pitfall: 'combineLatest waits for every source to emit once - seed with startWith/BehaviorSubject or the cart never renders.' },
  { n: 7, title: 'Coupon lookup', operators: 'switchMap, distinctUntilChanged', file: 'application/cart.store.ts',
    problem: 'Typing codes quickly, applying the same code twice.',
    choice: 'switchMap cancels the stale lookup; distinctUntilChanged skips no-op re-pricing.',
    pitfall: 'mergeMap here lets an old, slower lookup overwrite the newest answer.' },
  { n: 8, title: 'Checkout saga with compensation', operators: 'retry({delay}), concat, merge, exhaustMap, defer, finalize', file: 'application/checkout.saga.ts',
    problem: 'Charge a card then write an order; either step can fail; no distributed transaction exists.',
    choice: 'Retry only transient errors with jittered backoff, reuse one idempotency key, refund when the order write fails after the charge.',
    pitfall: 'switchMap on the Pay button cancels a payment mid-flight; mergeMap double-charges. exhaustMap ignores extra clicks.' },
  { n: 9, title: 'Faceted search page', operators: 'combineLatest, debounceTime, auditTime, groupBy, toArray', file: 'application/catalog-query.service.ts',
    problem: 'Six inputs of different cadence feed one list.',
    choice: 'Debounce only the noisy input, audit the firehose, group facets declaratively.',
    pitfall: 'Debouncing the combined stream makes dropdowns feel laggy. groupBy groups must each be consumed or they leak.' },
  { n: 10, title: 'Product page with independent failure domains', operators: 'forkJoin, combineLatest, switchMap, shareReplay', file: 'application/product-detail.facade.ts',
    problem: 'One failing section must not blank the page; navigating 3 -> 4 must not show 3\'s late response.',
    choice: 'Per-section withLoadState; switchMap on the route param; share the product stream.',
    pitfall: 'forkJoin is all-or-nothing and never emits for a stream that does not complete.' },
  { n: 11, title: 'Polling that cannot pile up', operators: 'timer, exhaustMap, switchMap, scan', file: 'application/ops-dashboard.service.ts',
    problem: 'Slow backend + 5s polling.',
    choice: 'exhaustMap drops ticks while a request is in flight; catchError inside it; scan keeps last good data.',
    pitfall: 'switchMap cancels every request before it completes; mergeMap floods your own API.' },
  { n: 12, title: 'Turn snapshots into events', operators: 'pairwise, concatMap, scan', file: 'application/ops-dashboard.service.ts',
    problem: 'API only returns current state, UI wants "what changed".',
    choice: 'Diff consecutive polls; concatMap preserves order.',
    pitfall: 'mergeMap interleaves batches and scrambles the activity feed.' },
  { n: 13, title: 'Events per time window', operators: 'bufferTime', file: 'application/ops-dashboard.service.ts',
    problem: 'Websocket firehose to a throughput chart.',
    choice: 'bufferTime emits an array per window, including empty ones, so the chart drops to zero.',
    pitfall: 'Using debounce/throttle loses the count; they drop values instead of aggregating.' },
  { n: 14, title: 'Driver vs lookup stream', operators: 'withLatestFrom', file: 'application/ops-dashboard.service.ts',
    problem: 'Enrich alerts with product names without re-emitting old alerts when names refresh.',
    choice: 'withLatestFrom only emits when the driver emits.',
    pitfall: 'combineLatest would replay every alert on each catalogue refresh. withLatestFrom drops driver values until the lookup has emitted once.' },
  { n: 15, title: 'Bounded fan-out with partial failure', operators: 'forkJoin, mergeMap(fn, 3), catchError per item, toArray', file: 'application/ops-dashboard.service.ts',
    problem: 'N+1 product lookups, some ids 404 (the mock data really has these).',
    choice: 'Cap concurrency at 3; catch per item so one 404 becomes a null title, not a failed profile.',
    pitfall: 'catchError after toArray fails the whole batch for one bad id.' },
  { n: 16, title: 'Custom operators and tail latency', operators: 'retry, race, timer, defer', file: 'rx/operators.ts (retryWithBackoff, hedged)',
    problem: 'Copy-pasted resilience logic; slow outliers.',
    choice: 'Encapsulate policies as typed operators. hedged() fires a second GET after N ms and races them.',
    pitfall: 'Never hedge or blind-retry non-idempotent writes.' },
];

@Component({
  selector: 'app-playbook-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './shop.css',
  template: `
    <p class="hint">
      Every scenario is implemented for real in this feature. Open the file, find the operators, then break them on
      purpose (swap exhaustMap for switchMap and watch what happens) - that is how this sticks.
    </p>
    @for (e of entries; track e.n) {
      <div class="panel">
        <h2>{{ e.n }}. {{ e.title }} <small>{{ e.operators }}</small></h2>
        <p><b>Problem:</b> {{ e.problem }}</p>
        <p><b>Choice:</b> {{ e.choice }}</p>
        <p class="low"><b>Pitfall:</b> {{ e.pitfall }}</p>
        <p class="muted">src/app/ecommerce/{{ e.file }}</p>
      </div>
    }
  `,
})
export class PlaybookPageComponent {
  protected readonly entries = ENTRIES;
}
