import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

// BUG: A search box fires individual HTTP requests on every keystroke with no
// debouncing and no switchMap — requests pile up, responses arrive out of order.

@Component({
  selector: 'app-dbg-race',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dbg-card">
      <div class="dbg-badge">08 — Race Conditions</div>
      <h2>Bug: Typeahead Search — Every Keystroke Fires a Request</h2>
      <p class="dbg-desc">
        The search input fires a new HTTP request on every <code>input</code> event.
        No debounce, no <code>switchMap</code> to cancel in-flight requests.
        Responses arrive out of order — the last character typed may show results
        for an earlier intermediate query.
      </p>
      <div class="dbg-issue-box">
        <b>🔴 Bug:</b> Type "user" quickly — 4 requests fire for "u", "us", "use", "user".
        If "use" resolves after "user", the results shown are for "use", not "user".
        Network tab shows all 4 in-flight simultaneously. No cancellation.
      </div>

      <div class="controls">
        <input
          class="search-input"
          type="text"
          placeholder="Type to search users (e.g. Le, Le, Lexi…)"
          (input)="onSearchBuggy($event)"
          [value]="query"
        />
        <button class="btn-secondary" (click)="reset()">Reset</button>
      </div>

      <div *ngIf="inflightCount > 0" class="spinner">
        ⏳ {{ inflightCount }} request(s) in flight simultaneously…
      </div>
      <div *ngIf="results.length" class="dbg-log">
        <div class="log-line ok">Results for query "{{ shownQuery }}" ({{ results.length }} users)</div>
        <div *ngFor="let u of results" class="log-line">{{ u.id }}: {{ u.name }} — {{ u.email }}</div>
      </div>
      <div class="dbg-log" *ngIf="reqLog.length">
        <div *ngFor="let r of reqLog" class="log-line" [class.dup]="r.includes('arrived')">{{r}}</div>
      </div>

      <div class="dbg-steps">
        <b>How to see in DevTools — Network Panel:</b>
        <ol>
          <li>DevTools → <b>Network</b> tab → filter by "users"</li>
          <li>Type "Lexi" quickly in the search box</li>
          <li>Watch 4 requests fire for each typed character</li>
          <li>Scroll the timing waterfall — see overlapping bars</li>
          <li>The last request to arrive (not necessarily for "Lexi") wins</li>
          <li>Fix: use RxJS <code>debounceTime(300)</code> + <code>switchMap</code></li>
        </ol>
      </div>
    </div>
  `,
  styles: [`
    .search-input {
      padding: 8px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 14px;
      width: 300px;
    }
  `],
  styleUrls: ['./shared-dbg.css']
})
export class DbgRaceComponent {
  private http = inject(HttpClient);

  query = '';
  results: any[] = [];
  shownQuery = '';
  inflightCount = 0;
  reqLog: string[] = [];

  onSearchBuggy(event: Event) {
    const val = (event.target as HTMLInputElement).value;
    this.query = val;
    if (!val.trim()) { this.results = []; return; }

    // BUG: no debounce, no switchMap — every character fires its own request
    this.inflightCount++;
    const firedAt = Date.now();
    this.reqLog.unshift(`[${new Date().toLocaleTimeString()}] fired for "${val}"`);

    this.http.get<any[]>('https://jsonplaceholder.typicode.com/users').subscribe({
      next: (users) => {
        this.inflightCount--;
        const elapsed = Date.now() - firedAt;
        this.reqLog.unshift(`[${new Date().toLocaleTimeString()}] arrived for "${val}" (${elapsed}ms) — overwrites result`);
        // Last to arrive wins — may show stale data
        this.results = users.filter(u =>
          u.name.toLowerCase().includes(val.toLowerCase()) ||
          u.username.toLowerCase().includes(val.toLowerCase())
        );
        this.shownQuery = val;
        if (this.reqLog.length > 10) this.reqLog = this.reqLog.slice(0, 10);
      },
      error: () => { this.inflightCount--; }
    });
  }

  reset() {
    this.query = '';
    this.results = [];
    this.shownQuery = '';
    this.inflightCount = 0;
    this.reqLog = [];
  }
}
