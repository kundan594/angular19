import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

// BUG: An O(n²) nested loop runs on the main thread blocking UI for hundreds of ms.
// It blocks the click event response — a classic Long Task visible in Performance panel.

@Component({
  selector: 'app-dbg-performance',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dbg-card">
      <div class="dbg-badge">05 — Performance Panel</div>
      <h2>Bug: O(n²) Loop Blocks Main Thread — Long Task</h2>
      <p class="dbg-desc">
        After posts are fetched, a nested loop computes a naive cross-comparison.
        The main thread is blocked for hundreds of milliseconds — the button appears
        frozen, animations stutter, and the Performance panel shows a <b>Long Task</b> (&gt;50ms).
      </p>
      <div class="dbg-issue-box">
        <b>🔴 Bug:</b> <code>processExpensive()</code> runs an <code>O(n²)</code> loop
        synchronously on the main thread. The UI is unresponsive for the duration.
        Total Blocking Time (TBT) goes up. Users notice "jank".
      </div>

      <div class="controls">
        <button class="btn-bug" (click)="runWithBug()" [disabled]="running">
          🔴 Fetch + Heavy Process (blocks UI)
        </button>
        <button class="btn-secondary" (click)="reset()" [disabled]="running">Reset</button>
      </div>

      <div *ngIf="running" class="spinner">⏳ Main thread blocked… UI is frozen</div>
      <div *ngIf="elapsed !== null && !running" class="dbg-fix-box">
        ✅ Done — main thread was blocked for <b>{{ elapsed }} ms</b>
        (visible as Long Task in Performance panel)
      </div>
      <div class="dbg-log" *ngIf="log.length">
        <div *ngFor="let l of log" class="log-line ok">{{l}}</div>
      </div>

      <div class="dbg-steps">
        <b>How to see in DevTools — Performance Panel:</b>
        <ol>
          <li>DevTools → <b>Performance</b> tab → click the ⏺ Record button</li>
          <li>Click "Fetch + Heavy Process" in the app</li>
          <li>Wait for it to finish, then stop recording</li>
          <li>In the flame chart, look for a <b>red corner</b> on the Long Task bar (&gt;50ms)</li>
          <li>Expand the <b>Main</b> thread track — find <code>processExpensive</code> on the stack</li>
          <li>Fix: move the computation to a <code>Worker</code> or chunk it with <code>requestIdleCallback</code></li>
        </ol>
      </div>
    </div>
  `,
  styleUrls: ['./shared-dbg.css']
})
export class DbgPerformanceComponent {
  private http = inject(HttpClient);

  running = false;
  elapsed: number | null = null;
  log: string[] = [];

  runWithBug() {
    this.running = true;
    this.elapsed = null;
    this.log = [];
    this.http.get<any[]>('https://jsonplaceholder.typicode.com/posts').subscribe({
      next: (posts) => {
        this.log.push(`Fetched ${posts.length} posts. Starting expensive process…`);
        const t0 = performance.now();
        // BUG: O(n²) — compares every post title against every other
        this.processExpensive(posts);
        const t1 = performance.now();
        this.elapsed = Math.round(t1 - t0);
        this.log.push(`Processed ${posts.length * posts.length} comparisons in ${this.elapsed}ms`);
        this.running = false;
      },
      error: () => { this.running = false; }
    });
  }

  private processExpensive(posts: any[]) {
    let matches = 0;
    // BUG: O(n²) nested loop — synchronous, blocks main thread
    for (let i = 0; i < posts.length; i++) {
      for (let j = 0; j < posts.length; j++) {
        if (posts[i].userId === posts[j].userId) {
          matches++;
        }
      }
    }
    this.log.push(`Found ${matches} same-user pairs (O(n²) algorithm)`);
  }

  reset() {
    this.running = false;
    this.elapsed = null;
    this.log = [];
  }
}
