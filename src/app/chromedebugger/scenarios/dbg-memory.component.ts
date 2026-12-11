import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { interval } from 'rxjs';

// BUG: An interval subscription is never unsubscribed (no ngOnDestroy cleanup).
// Each visit to this route adds another live subscription — memory and CPU grow.

@Component({
  selector: 'app-dbg-memory',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dbg-card">
      <div class="dbg-badge">06 — Memory Panel</div>
      <h2>Bug: Leaked RxJS Subscription — Memory Never Freed</h2>
      <p class="dbg-desc">
        A polling interval is started in <code>ngOnInit</code> but never unsubscribed.
        Every time the component mounts a new subscription is added.
        Navigating away and back multiplies the active subscriptions.
      </p>
      <div class="dbg-issue-box">
        <b>🔴 Bug:</b> <code>interval(1000).subscribe()</code> runs forever.
        No <code>ngOnDestroy</code> / <code>unsubscribe()</code>.
        After navigating away and back 5× there are 5 independent intervals firing.
        The Heap snapshot shows the component instance retained in memory.
      </div>

      <div class="controls">
        <button class="btn-bug" (click)="addLeak()">
          ⚡ Add Another Leaked Subscription (total: {{ leakCount }})
        </button>
        <button class="btn-secondary" (click)="reset()">Reset (clears UI but NOT subscriptions)</button>
      </div>

      <div class="dbg-log" *ngIf="ticks.length">
        <div *ngFor="let t of ticks" class="log-line dup">{{t}}</div>
      </div>

      <div class="dbg-steps">
        <b>How to see in DevTools — Memory Panel:</b>
        <ol>
          <li>Click "Add Another Leaked Subscription" 3×</li>
          <li>Watch the log — all 3 timers fire simultaneously</li>
          <li>DevTools → <b>Memory</b> → take a Heap snapshot</li>
          <li>Search for <code>Subscription</code> in the snapshot filter</li>
          <li>See multiple retained <code>SafeSubscriber</code> instances</li>
          <li>Fix: store sub in a field and call <code>this.sub.unsubscribe()</code> in <code>ngOnDestroy</code></li>
        </ol>
      </div>
    </div>
  `,
  styleUrls: ['./shared-dbg.css']
})
export class DbgMemoryComponent implements OnInit, OnDestroy {
  leakCount = 0;
  ticks: string[] = [];

  // Intentionally NOT stored — can never be unsubscribed
  ngOnInit() {
    this.addLeak(); // first leak on mount
  }

  addLeak() {
    this.leakCount++;
    const id = this.leakCount;
    // BUG: no reference kept — impossible to unsubscribe
    interval(1500).subscribe(() => {
      const t = new Date().toLocaleTimeString();
      this.ticks.unshift(`[${t}] Sub #${id} fired (total subs alive: ${this.leakCount})`);
      if (this.ticks.length > 20) this.ticks.pop();
    });
  }

  reset() {
    this.ticks = [];
  }

  ngOnDestroy() {
    // BUG: nothing to unsubscribe — references were never stored
    // Fix would be: this.subs.forEach(s => s.unsubscribe());
  }
}
