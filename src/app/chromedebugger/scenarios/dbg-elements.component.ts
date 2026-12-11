import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

// BUG: Developer added a real click listener in ngOnInit with no cleanup.
// Every time Angular re-runs ngOnInit (e.g. route revisit) another listener stacks.
// The button also fires the *ngFor handler — so two separate callbacks fire.
// DevTools → Elements → select button → Event Listeners tab → see duplicates.

@Component({
  selector: 'app-dbg-elements',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dbg-card">
      <div class="dbg-badge">01 — Elements Panel</div>
      <h2>Bug: Duplicate Event Listeners on DOM Button</h2>
      <p class="dbg-desc">
        A developer manually called <code>addEventListener('click')</code> inside
        <code>ngOnInit</code> on the same button that already has an Angular
        <code>(click)</code> binding. No <code>removeEventListener</code> was added.
        Each re-init stacks another listener.
      </p>
      <div class="dbg-issue-box">
        <b>🔴 Bug consequence:</b> clicking the button fires N handlers silently —
        the same POST is submitted N times to the API. The user sees one click but
        the network tab shows N identical requests.
      </div>
      <div class="controls">
        <button #bugBtn class="btn-bug" (click)="onAngularClick()">
          👆 Click Me — Angular listeners: {{ angularFires }}
        </button>
        <button class="btn-secondary" (click)="addRawListener()">
          ⚡ Simulate Re-init (add raw listener #{{ rawCount + 1 }})
        </button>
      </div>
      <div class="dbg-log" *ngIf="log.length">
        <div *ngFor="let l of log" class="log-line" [class.dup]="l.includes('RAW')">{{l}}</div>
      </div>
      <div class="dbg-steps">
        <b>How to see in DevTools:</b>
        <ol>
          <li>Click "Simulate Re-init" 3×</li>
          <li>DevTools → Elements → select the blue button → <b>Event Listeners tab</b></li>
          <li>Uncheck "Resolve Framework listeners"</li>
          <li>Expand <code>click</code> → see multiple entries on same element</li>
          <li>Console: <code>getEventListeners($0).click.length</code> → count > 1</li>
          <li>Now click the blue button → each raw listener fires a separate API POST</li>
        </ol>
      </div>
      <div class="api-log" *ngIf="apiLog.length">
        <b>Network requests fired:</b>
        <div *ngFor="let a of apiLog" class="api-line">{{a}}</div>
      </div>
    </div>
  `,
  styleUrls: ['./shared-dbg.css']
})
export class DbgElementsComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private btn!: HTMLButtonElement;

  angularFires = 0;
  rawCount = 0;
  log: string[] = [];
  apiLog: string[] = [];

  private rawHandlers: (() => void)[] = [];

  ngOnInit() {
    // BUG: setTimeout needed because ViewChild is not available yet in ngOnInit
    // so developer used querySelector — but adds listener every ngOnInit call
    setTimeout(() => {
      this.btn = document.querySelector('.btn-bug') as HTMLButtonElement;
      this.addRawListener(); // simulates what ngOnInit with addEventListener does
    }, 100);
  }

  addRawListener() {
    if (!this.btn) this.btn = document.querySelector('.btn-bug') as HTMLButtonElement;
    if (!this.btn) return;
    this.rawCount++;
    const count = this.rawCount;
    const handler = () => {
      const t = new Date().toLocaleTimeString();
      this.log.push(`[${t}] 🔴 RAW listener #${count} fired → POST /posts`);
      // each raw listener fires its own API call
      this.http.post('https://jsonplaceholder.typicode.com/posts', {
        title: `duplicate-${count}`, body: 'from raw listener', userId: count
      }).subscribe((r: any) => {
        this.apiLog.push(`POST /posts → 201  id:${r.id}  (from raw listener #${count})`);
      });
    };
    Object.defineProperty(handler, 'name', { value: `rawHandler_${count}` });
    this.rawHandlers.push(handler);
    this.btn.addEventListener('click', handler);
  }

  onAngularClick() {
    this.angularFires++;
    this.log.push(`[${new Date().toLocaleTimeString()}] 🟢 Angular (click) binding fired`);
  }

  ngOnDestroy() {
    // BUG: cleanup exists here but developer forgot to call it on re-init
    // this.rawHandlers.forEach(h => this.btn?.removeEventListener('click', h));
  }
}
