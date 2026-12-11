import { Component, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

// BUG: Developer swallows errors silently with an empty catch block.
// console.error is commented out. The loading spinner never stops.
// ng.getComponent() in console shows error:'swallowed' but UI shows nothing.

@Component({
  selector: 'app-dbg-console',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dbg-card">
      <div class="dbg-badge">02 — Console Panel</div>
      <h2>Bug: Silent Error Swallow — Spinner Never Stops</h2>
      <p class="dbg-desc">
        The developer added <code>catchError(() => EMPTY)</code> and commented out
        <code>console.error</code>. When the API call fails (or returns unexpectedly),
        <code>loading</code> stays <code>true</code> forever and the user sees an
        infinite spinner with no error message.
      </p>
      <div class="dbg-issue-box">
        <b>🔴 Bug consequence:</b> User sees a spinner indefinitely. No error in the UI.
        No error in the Console (swallowed). The only way to find it is
        <code>ng.getComponent($0).lastError</code> in Console, or a conditional breakpoint.
      </div>

      <div class="controls">
        <button class="btn-bug" (click)="loadWithBug()">
          🔴 Load (bug — swallows error)
        </button>
        <button class="btn-secondary" (click)="loadBadId()">
          💥 Load ID 99999 (forces 404 path)
        </button>
        <button class="btn-secondary" (click)="reset()">Reset</button>
      </div>

      <div class="spinner-area">
        <div *ngIf="loading" class="spinner">⏳ Loading… (will never stop)</div>
        <div *ngIf="!loading && posts.length" class="data-table">
          <div *ngFor="let p of posts" class="row">
            <b>{{p.id}}</b> {{p.title | slice:0:60}}
          </div>
        </div>
      </div>

      <div class="dbg-steps">
        <b>How to see in DevTools:</b>
        <ol>
          <li>Click "Load (bug)" — spinner appears</li>
          <li>Console: <code>ng.getComponent(document.querySelector('app-dbg-console')).lastError</code></li>
          <li>Console: <code>ng.getComponent(document.querySelector('app-dbg-console')).loading</code> → true forever</li>
          <li>Network tab → see the request → check status</li>
          <li>Sources → set a breakpoint in the <code>catchError</code> block to catch the silent swallow</li>
          <li>Click "Load ID 99999" → 404 is swallowed, spinner still running, no UI feedback</li>
        </ol>
      </div>
    </div>
  `,
  styleUrls: ['./shared-dbg.css']
})
export class DbgConsoleComponent implements OnInit {
  private http = inject(HttpClient);

  loading = false;
  posts: any[] = [];
  lastError: any = null;

  ngOnInit() {}

  loadWithBug() {
    this.loading = true;
    this.lastError = null;
    this.posts = [];
    this.http.get<any[]>('https://jsonplaceholder.typicode.com/posts').subscribe({
      next: (data) => {
        this.posts = data.slice(0, 10);
        this.loading = false;
      },
      error: (err) => {
        this.lastError = err;
        // BUG: developer commented this out — no visible error
        // console.error('Failed to load posts', err);
        // BUG: forgot to set loading = false
        // this.loading = false;
      }
    });
  }

  loadBadId() {
    this.loading = true;
    this.lastError = null;
    this.posts = [];
    // BUG: hits a non-existent resource — jsonplaceholder returns 404
    // but error is swallowed silently
    this.http.get<any>('https://jsonplaceholder.typicode.com/posts/99999999').subscribe({
      next: (data) => {
        this.posts = [data];
        this.loading = false;
      },
      error: (err) => {
        this.lastError = { status: err.status, message: err.message };
        // BUG: silent — no loading=false, no UI feedback
      }
    });
  }

  reset() {
    this.loading = false;
    this.posts = [];
    this.lastError = null;
  }
}
