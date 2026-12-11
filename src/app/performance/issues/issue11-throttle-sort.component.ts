import { Component } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';
import { PUser, POrder, makeOrders, makeUsers } from '../perf-data';

@Component({
  selector: 'app-issue11-throttle-sort',
  standalone: true,
  imports: [PerfShellComponent],
  template: `
    <app-perf-shell
      badge="11" panel="Performance" title="Looks fine on a fast PC, Long Task for real users"
      [issue]="'On your dev machine the sort finishes in a few ms and nobody complains. On a mid-range laptop (4× slower) or budget phone (6× slower) the same code becomes a Long Task and the UI freezes.'"
      [cause]="'The sort comparator calls users.find() twice per comparison. Sorting 4000 items does ~48 000 comparisons → ~96 000 find() calls, each scanning thousands of users. Cost = O(n log n × m), invisible on fast hardware.'"
      [steps]="steps">

      <div class="pf-row"><button class="pf-btn pf-bad" (click)="run()">Sort orders by user name</button></div>
      <div class="pf-stat">{{ status }}</div>
      <div class="pf-log">@for (h of history; track $index) { <div>{{ h }}</div> }</div>
    </app-perf-shell>
  `,
})
export class Issue11ThrottleSortComponent {
  private users: PUser[] = makeUsers(4000);
  private orders: POrder[] = makeOrders(4000, 4000);
  status = 'Not run yet';
  history: string[] = [];

  steps = [
    'Performance → ⚙ Capture settings → CPU: No throttling. Record → click button → Stop. Note the duration.',
    'Set CPU: 4× slowdown. Record again → the same click is ~4× wider and shows a red Long Task triangle.',
    'Set CPU: 6× slowdown → severe jank.',
    'The log below stores each run duration so you can compare across throttle settings.',
    'Bottom-Up: Array.find is #1 Self Time regardless of throttle — only its size changes.',
  ];

  run() {
    performance.mark('sort-start');
    const t0 = performance.now();
    const sorted = [...this.orders].sort((a, b) => {
      const ua = this.users.find(u => u.id === a.userId); // ISSUE: O(n) lookup inside comparator
      const ub = this.users.find(u => u.id === b.userId); // ISSUE: and again, for every comparison
      return (ua?.name ?? '').localeCompare(ub?.name ?? '');
    });
    const ms = performance.now() - t0;
    performance.mark('sort-end');
    performance.measure('throttle_sort', 'sort-start', 'sort-end');
    this.status = `Sorted ${sorted.length} rows in ${ms.toFixed(0)} ms` + (ms > 50 ? '  ❌ Long Task' : '  ✅');
    this.history.unshift(`${new Date().toLocaleTimeString()}  ${ms.toFixed(0)} ms`);
  }
}
