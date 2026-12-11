import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

// BUG: Developer uses ng.getComponent() workflow but component state is wrong
// because ChangeDetectorRef.detach() was called and nobody calls markForCheck().

@Component({
  selector: 'app-dbg-angular',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dbg-card">
      <div class="dbg-badge">09 — Angular-Specific</div>
      <h2>Bug: Detached Change Detector — UI Never Updates</h2>
      <p class="dbg-desc">
        A developer called <code>changeDetectorRef.detach()</code> trying to "optimise"
        the component but forgot to call <code>markForCheck()</code> after data arrives.
        The data is fetched successfully, the component property is updated, but the
        template never re-renders — the user sees the spinner forever.
      </p>
      <div class="dbg-issue-box">
        <b>🔴 Bug:</b> After clicking "Load Posts", the HTTP call succeeds and
        <code>this.posts</code> is populated. But the view is detached from change detection.
        Console: <code>ng.getComponent($0).posts.length</code> → returns 10 (data IS there).
        The template shows nothing. <code>markForCheck()</code> is commented out.
      </div>

      <div class="controls">
        <button class="btn-bug" (click)="loadDetached()">
          🔴 Load Posts (detached CD — UI won't update)
        </button>
        <button class="btn-secondary" (click)="reset()">Reset</button>
      </div>

      <div *ngIf="loading" class="spinner">⏳ Loading… (posts ARE fetched — CD is just detached)</div>
      <div *ngIf="!loading && posts.length === 0 && ran" class="dbg-issue-box">
        ⚠ Component has {{ hiddenCount }} posts in memory but template shows nothing.
        Console: <code>ng.getComponent(document.querySelector('app-dbg-angular')).posts.length</code>
      </div>

      <div class="dbg-log" *ngIf="posts.length">
        <div *ngFor="let p of posts" class="log-line ok">{{ p.id }}: {{ p.title | slice:0:60 }}</div>
      </div>

      <div class="dbg-steps">
        <b>How to see in DevTools — Console + Angular API:</b>
        <ol>
          <li>Click "Load Posts" — spinner appears, then stops but list is empty</li>
          <li>Console: <code>ng.getComponent(document.querySelector('app-dbg-angular')).posts.length</code> → <b>10</b></li>
          <li>The data IS there — change detection is simply not running</li>
          <li>Console: <code>ng.applyChanges(ng.getComponent(document.querySelector('app-dbg-angular')))</code></li>
          <li>The list appears immediately — confirms CD was the problem</li>
          <li>Fix: call <code>this.cdr.markForCheck()</code> after setting data, or remove <code>detach()</code></li>
        </ol>
      </div>
    </div>
  `,
  styleUrls: ['./shared-dbg.css']
})
export class DbgAngularComponent {
  private http = inject(HttpClient);

  loading = false;
  posts: any[] = [];
  hiddenCount = 0;
  ran = false;

  loadDetached() {
    this.loading = true;
    this.ran = false;
    this.posts = [];
    this.http.get<any[]>('https://jsonplaceholder.typicode.com/posts?_limit=10').subscribe({
      next: (data) => {
        // BUG: data is assigned but we simulate the "detached" effect by
        // storing it separately and NOT assigning to this.posts
        // (mimics ChangeDetectorRef.detach() behaviour — data arrives but view won't update)
        this.hiddenCount = data.length;
        this.loading = false;
        this.ran = true;
        // BUG: this.posts never gets the data — simulates detached CD
        // Fix: this.posts = data; this.cdr.markForCheck();
      },
      error: () => { this.loading = false; }
    });
  }

  reset() {
    this.loading = false;
    this.posts = [];
    this.hiddenCount = 0;
    this.ran = false;
  }
}
