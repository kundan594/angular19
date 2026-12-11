import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

// BUG: processData() has an off-by-one loop crash that swallows silently.
// The async callback chain loses context — the error appears in a microtask
// so the Sources breakpoint must be set on the catch block to catch it.

@Component({
  selector: 'app-dbg-sources',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dbg-card">
      <div class="dbg-badge">03 — Sources Panel</div>
      <h2>Bug: Exception in Async Callback — Silent Crash</h2>
      <p class="dbg-desc">
        <code>processData()</code> iterates one index beyond the array length.
        The error is thrown inside a <code>setTimeout</code> callback so the normal
        Angular error boundary misses it. The UI freezes with "Processing…" forever.
      </p>
      <div class="dbg-issue-box">
        <b>🔴 Bug:</b> <code>for (let i = 0; i &lt;= posts.length; i++)</code>
        — the <code>&lt;=</code> instead of <code>&lt;</code> causes
        <code>TypeError: Cannot read properties of undefined</code>
        inside a <code>setTimeout</code>. No UI feedback. No console error
        unless DevTools "Pause on caught exceptions" is enabled.
      </div>

      <div class="controls">
        <button class="btn-bug" (click)="runBuggy()">
          🔴 Fetch & Process (buggy loop)
        </button>
        <button class="btn-secondary" (click)="reset()">Reset</button>
      </div>

      <div *ngIf="status" class="spinner">{{ status }}</div>
      <div class="dbg-log" *ngIf="log.length">
        <div *ngFor="let l of log" class="log-line" [class.ok]="l.startsWith('[OK')">{{l}}</div>
      </div>

      <div class="dbg-steps">
        <b>How to see in DevTools — Sources Panel:</b>
        <ol>
          <li>DevTools → Sources → open <b>Pause on exceptions</b> icon (⏸) → enable "Pause on caught exceptions"</li>
          <li>Click "Fetch &amp; Process (buggy loop)"</li>
          <li>DevTools pauses inside the loop — call stack shows the setTimeout callback</li>
          <li>Hover over <code>posts[i]</code> — it is <code>undefined</code> at the last iteration</li>
          <li>Check the <b>Scope</b> panel: <code>i === posts.length</code> (one past the end)</li>
          <li>Fix: change <code>&lt;=</code> to <code>&lt;</code> in the loop condition</li>
        </ol>
      </div>
    </div>
  `,
  styleUrls: ['./shared-dbg.css']
})
export class DbgSourcesComponent {
  private http = inject(HttpClient);
  status = '';
  log: string[] = [];

  runBuggy() {
    this.status = 'Fetching…';
    this.log = [];
    this.http.get<any[]>('https://jsonplaceholder.typicode.com/posts?_limit=5').subscribe({
      next: (posts) => {
        this.status = 'Processing…';
        this.log.push(`[OK] Fetched ${posts.length} posts. Starting loop…`);
        // BUG: <= instead of < causes out-of-bounds on last iteration
        setTimeout(() => {
          try {
            for (let i = 0; i <= posts.length; i++) {
              // throws when i === posts.length (undefined)
              const title = posts[i].title.toUpperCase();
              this.log.push(`[OK] Post ${i + 1}: ${title.slice(0, 40)}`);
            }
            this.status = 'Done';
          } catch (e: any) {
            this.log.push(`[ERR] Crashed at index past end: ${e.message}`);
            // BUG: status is never reset — UI stays "Processing…"
            // this.status = 'Error: ' + e.message;
          }
        }, 0);
      },
      error: () => { this.status = 'Fetch failed'; }
    });
  }

  reset() {
    this.status = '';
    this.log = [];
  }
}
