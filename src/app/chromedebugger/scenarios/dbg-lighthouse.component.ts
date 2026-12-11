import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

// BUG: Render-blocking — a huge synchronous computation runs during bootstrap,
// delaying FCP/LCP. Also: all 100 posts are loaded on init, unused images queued.

@Component({
  selector: 'app-dbg-lighthouse',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dbg-card">
      <div class="dbg-badge">10 — Lighthouse</div>
      <h2>Bug: Render-Blocking Computation + Over-Fetching Delays LCP</h2>
      <p class="dbg-desc">
        On component init a synchronous Fibonacci computation blocks the main thread
        before the first paint. Then all 100 posts are fetched when only 5 are displayed —
        classic over-fetching that inflates TTFB contribution and Largest Contentful Paint.
      </p>
      <div class="dbg-issue-box">
        <b>🔴 Bug 1 (FCP/LCP):</b> <code>heavyFib(42)</code> runs synchronously in the
        constructor — main thread blocked before any frame is painted.<br><br>
        <b>🔴 Bug 2 (Over-fetch):</b> All 100 posts are fetched even though only 5 are shown.
        95 objects are downloaded and thrown away every page load.
      </div>

      <div class="controls">
        <button class="btn-bug" (click)="runAuditScenario()">
          🔴 Simulate Page Load (blocks + over-fetches)
        </button>
        <button class="btn-secondary" (click)="reset()">Reset</button>
      </div>

      <div *ngIf="blocking" class="spinner">⏳ Main thread blocked by fib(42)… ({{ fibResult }})</div>
      <div *ngIf="fibResult !== null && !blocking" class="dbg-issue-box">
        Fib(42) = {{ fibResult }} — took <b>{{ fibElapsed }}ms</b> synchronously (this blocked FCP)
      </div>

      <div *ngIf="posts.length" class="dbg-log">
        <div class="log-line dup">Fetched {{ totalFetched }} posts — only showing 5 (95 wasted)</div>
        <div *ngFor="let p of posts" class="log-line ok">{{ p.id }}: {{ p.title | slice:0:55 }}</div>
      </div>

      <div class="dbg-steps">
        <b>How to see in DevTools — Lighthouse &amp; Performance:</b>
        <ol>
          <li>DevTools → <b>Lighthouse</b> → run audit (Mobile, all categories)</li>
          <li>Check <b>Total Blocking Time</b> — will be elevated due to fib sync work</li>
          <li>Check <b>"Reduce unused JavaScript"</b> and <b>"Avoid enormous network payloads"</b></li>
          <li>Performance tab: record a reload — see the Long Task before first paint</li>
          <li>Network tab: the posts request returns 100 items, only 5 displayed</li>
          <li>Fix bug 1: move computation to a Web Worker or use <code>requestIdleCallback</code></li>
          <li>Fix bug 2: add <code>?_limit=5</code> to the API URL</li>
        </ol>
      </div>
    </div>
  `,
  styleUrls: ['./shared-dbg.css']
})
export class DbgLighthouseComponent {
  private http = inject(HttpClient);

  blocking = false;
  fibResult: number | null = null;
  fibElapsed: number | null = null;
  posts: any[] = [];
  totalFetched = 0;

  runAuditScenario() {
    this.reset();
    this.blocking = true;

    // BUG 1: synchronous heavy work blocks main thread
    setTimeout(() => {
      const t0 = performance.now();
      this.fibResult = this.heavyFib(42);
      this.fibElapsed = Math.round(performance.now() - t0);
      this.blocking = false;

      // BUG 2: fetch all 100 posts, only show 5
      this.http.get<any[]>('https://jsonplaceholder.typicode.com/posts').subscribe({
        next: (all) => {
          this.totalFetched = all.length;
          this.posts = all.slice(0, 5); // 95 records thrown away
        }
      });
    }, 0);
  }

  private heavyFib(n: number): number {
    // BUG: naive exponential recursion — no memoization
    if (n <= 1) return n;
    return this.heavyFib(n - 1) + this.heavyFib(n - 2);
  }

  reset() {
    this.blocking = false;
    this.fibResult = null;
    this.fibElapsed = null;
    this.posts = [];
    this.totalFetched = 0;
  }
}
