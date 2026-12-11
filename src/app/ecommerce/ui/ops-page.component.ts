import { AsyncPipe, CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Subject, switchMap } from 'rxjs';
import { Customer360, OpsDashboard } from '../application/ops-dashboard.service';
import { withLoadState } from '../rx/operators';

/**
 * Every widget below is an independent subscription to a SHARED, ref-counted source.
 * Leaving the page drops the last subscriber => polling timer, fake websocket and
 * accumulators all stop automatically. Verify it: open DevTools > Network, leave /ops,
 * and watch the /orders polling stop.
 */
@Component({
  selector: 'app-ops-page',
  standalone: true,
  imports: [AsyncPipe, CurrencyPipe, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './shop.css',
  template: `
    <p class="hint">
      Scenarios 11-15 &middot; polling with <b>exhaustMap</b>, snapshot diffing with <b>pairwise</b>, <b>bufferTime</b>
      throughput, <b>withLatestFrom</b> alerts, and a bounded-concurrency <b>mergeMap</b> customer lookup.
    </p>

    <div class="row between" style="margin-bottom: 1rem">
      <button class="ghost" (click)="togglePause()">{{ paused() ? 'Resume polling' : 'Pause polling' }}</button>
      @if (ops.orders$ | async; as poll) {
        <span class="muted">
          Last poll {{ poll.polledAt | date: 'mediumTime' }}
          @if (poll.lastError) { &middot; <span class="out">{{ poll.lastError }} (showing last good data)</span> }
        </span>
      }
    </div>

    <div class="two">
      <div class="panel">
        <h2>Orders by status <small>groupBy + reduce</small></h2>
        <table>
          <tr><th>Status</th><th>Orders</th><th>Revenue</th></tr>
          @for (r of ops.revenue$ | async; track r.status) {
            <tr><td><span class="pill" [class]="'pill ' + r.status">{{ r.status }}</span></td><td>{{ r.orders }}</td><td>{{ r.revenue | currency }}</td></tr>
          }
        </table>
      </div>

      <div class="panel">
        <h2>Sales per 2s window <small>bufferTime</small></h2>
        <div class="bars">
          @for (n of ops.throughput$ | async; track $index) { <span [style.height.%]="n * 20" [title]="n + ' sales'"></span> }
        </div>
      </div>

      <div class="panel">
        <h2>Order status changes <small>pairwise diff (simulated progression)</small></h2>
        @for (c of ops.statusChanges$ | async; track c.at + '-' + c.orderId) {
          <div>Order #{{ c.orderId }}: {{ c.from }} &rarr; <b>{{ c.to }}</b> <span class="muted">{{ c.at | date: 'mediumTime' }}</span></div>
        } @empty { <div class="state">Waiting for a status to change...</div> }
      </div>

      <div class="panel">
        <h2>Low-stock alerts <small>threshold CROSSING, not every tick</small></h2>
        @for (a of ops.alertFeed$ | async; track a.at + a.title) {
          <div class="low">{{ a.title }} dropped to {{ a.qty }}</div>
        } @empty { <div class="state">No alerts yet.</div> }
      </div>
    </div>

    <div class="panel">
      <h2>Customer 360 <small>forkJoin + mergeMap(concurrency 3) + per-item catchError</small></h2>
      <div class="row">
        @for (id of [1, 2, 3, 4]; track id) { <button class="ghost" (click)="select$.next(id)">User {{ id }}</button> }
      </div>
      @if (profile$ | async; as p) {
        @switch (p.status) {
          @case ('loading') { <div class="state">Resolving products...</div> }
          @case ('error') { <div class="state error">{{ p.message }}</div> }
          @case ('ready') {
            @if (p.data; as c) {
              <h3>{{ c.user.name }} <small class="muted">{{ c.user.email }} &middot; {{ c.user.role }}</small></h3>
              <p>Lifetime value: <b>{{ c.lifetimeValue | currency }}</b> across {{ c.orders.length }} orders</p>
              @for (i of c.items; track $index) {
                <div>{{ i.quantity }} &times; {{ i.title ?? 'Discontinued product #' + i.productId }}</div>
              }
            } @else { <div class="state">User not found.</div> }
          }
        }
      }
    </div>
  `,
})
export class OpsPageComponent {
  protected readonly ops = inject(OpsDashboard);
  protected readonly paused = signal(false);
  protected readonly select$ = new Subject<number>();

  // switchMap: clicking another user cancels the previous lookup's remaining requests.
  protected readonly profile$ = this.select$.pipe(
    switchMap((id) => this.ops.customer360(id).pipe(withLoadState<Customer360 | null>())),
  );

  protected togglePause(): void {
    this.paused.update((p) => !p);
    this.ops.setPaused(this.paused());
  }
}
