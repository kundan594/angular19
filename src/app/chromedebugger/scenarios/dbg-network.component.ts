import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

// BUG: Two HTTP requests race — no switchMap/takeUntil cancel.
// The slower one overwrites the faster one's result, showing stale data.

@Component({
  selector: 'app-dbg-network',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dbg-card">
      <div class="dbg-badge">04 — Network Panel</div>
      <h2>Bug: HTTP Race Condition — Stale Response Overwrites Fresh Data</h2>
      <p class="dbg-desc">
        Clicking a user ID fires a new HTTP request. Without cancelling the previous one,
        two requests race. The slower response (older data) can arrive last and overwrite
        the result the user actually asked for.
      </p>
      <div class="dbg-issue-box">
        <b>🔴 Bug:</b> Each button fires an independent <code>.subscribe()</code>.
        Click "User 1" then immediately "User 3" — if user 1's response arrives last
        it will display as if you selected user 3 but showing user 1's posts.
        Network tab shows both requests in flight simultaneously.
      </div>

      <div class="controls">
        <button class="btn-bug"       (click)="loadBuggy(1)">👤 User 1 (buggy)</button>
        <button class="btn-bug"       (click)="loadBuggy(2)">👤 User 2 (buggy)</button>
        <button class="btn-bug"       (click)="loadBuggy(3)">👤 User 3 (buggy)</button>
        <button class="btn-secondary" (click)="reset()">Reset</button>
      </div>

      <div *ngIf="loading" class="spinner">⏳ Fetching… ({{ inflightCount }} in-flight)</div>
      <div *ngIf="result.length" class="dbg-log">
        <div class="log-line ok">Showing posts for User {{ shownUserId }} ({{ result.length }} posts)</div>
        <div *ngFor="let p of result" class="log-line">{{ p.id }}: {{ p.title | slice:0:55 }}</div>
      </div>

      <div class="dbg-steps">
        <b>How to see in DevTools — Network Panel:</b>
        <ol>
          <li>Open DevTools → <b>Network</b> tab → filter by "posts"</li>
          <li>Click "User 1 (buggy)" then <i>immediately</i> click "User 3 (buggy)"</li>
          <li>Watch two <code>GET /posts?userId=…</code> requests appear simultaneously</li>
          <li>The one that finishes last "wins" — check the response body vs. the button you clicked</li>
          <li>Fix: use <code>switchMap</code> so clicking a new user cancels the previous request</li>
          <li>Network panel: cancelled request shows status <b>(cancelled)</b> with the fix</li>
        </ol>
      </div>
    </div>
  `,
  styleUrls: ['./shared-dbg.css']
})
export class DbgNetworkComponent {
  private http = inject(HttpClient);

  loading = false;
  result: any[] = [];
  shownUserId = 0;
  inflightCount = 0;

  loadBuggy(userId: number) {
    this.loading = true;
    this.inflightCount++;
    // BUG: no cancellation of previous request
    this.http.get<any[]>(`https://jsonplaceholder.typicode.com/posts?userId=${userId}`)
      .subscribe({
        next: (posts) => {
          this.inflightCount--;
          // Last response wins — may show stale data
          this.result = posts.slice(0, 8);
          this.shownUserId = userId;
          if (this.inflightCount === 0) this.loading = false;
        },
        error: () => {
          this.inflightCount--;
          if (this.inflightCount === 0) this.loading = false;
        }
      });
  }

  reset() {
    this.loading = false;
    this.result = [];
    this.shownUserId = 0;
    this.inflightCount = 0;
  }
}
