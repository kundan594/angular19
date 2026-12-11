import { Component } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';

@Component({
  selector: 'app-issue01-long-task',
  standalone: true,
  imports: [PerfShellComponent],
  template: `
    <app-perf-shell
      badge="01" panel="Performance" title="Long Task freezes the UI"
      [issue]="'A synchronous loop keeps the main thread busy. While it runs the browser cannot paint, cannot run click handlers and cannot process typing. Any task over 50 ms is a Long Task (red triangle in the flame chart).'"
      [cause]="'busyWait() is a while-loop that never yields. JavaScript is single-threaded, so nothing else (input, paint, timers) can run until the loop ends. Real-life versions: big JSON.parse, huge array sort, sync loops over API data.'"
      [steps]="steps">

      <input class="pf-input" placeholder="Type here right after clicking a button — keystrokes are delayed / lost…" />

      <div class="pf-row">
        <button class="pf-btn" (click)="run(10)">10 ms (safe)</button>
        <button class="pf-btn" (click)="run(60)">60 ms (Long Task)</button>
        <button class="pf-btn pf-bad" (click)="run(300)">300 ms</button>
        <button class="pf-btn pf-bad" (click)="run(1500)">1500 ms (frozen)</button>
        <button class="pf-btn" (click)="clicks = clicks + 1">Click counter: {{ clicks }}</button>
      </div>

      <div class="pf-stat">{{ status }}</div>
    </app-perf-shell>
  `,
})
export class Issue01LongTaskComponent {
  clicks = 0;
  status = 'Idle';

  steps = [
    'DevTools → Performance → click Record (⏺).',
    'Click the "300 ms" button once, wait for the status line, then Stop.',
    'In Main track find a wide yellow block with a RED triangle = Long Task.',
    'Click it → Summary shows total time. The "Timings" row shows the LongTask_… mark.',
    'Repeat with 10 ms: thin bar, no red triangle. Compare the two.',
  ];

  run(ms: number) {
    const t0 = performance.now();
    performance.mark('lt-start');
    // ISSUE: busy-wait on the main thread. No await, no setTimeout, no Worker → UI is frozen for `ms`.
    this.busyWait(ms);
    performance.mark('lt-end');
    performance.measure(`LongTask_${ms}ms`, 'lt-start', 'lt-end');
    this.status = `Blocked main thread for ${(performance.now() - t0).toFixed(0)} ms` + (ms >= 50 ? '  ❌ Long Task' : '  ✅ under 50 ms');
  }

  private busyWait(ms: number) {
    const end = performance.now() + ms;
    while (performance.now() < end) { /* spin */ }
  }
}
