import { Component } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';
import { PUser, POrder, makeOrders, makeUsers } from '../perf-data';
import { timed } from '../perf-timing';

@Component({
  selector: 'app-issue04-bottom-up',
  standalone: true,
  imports: [PerfShellComponent],
  template: `
    <app-perf-shell
      badge="04" panel="Performance" title="Self-time hotspot (Bottom-Up)"
      [issue]="'One click processes 3000 orders and takes a long time. The flame chart is wide but it is not obvious WHICH function is guilty — Bottom-Up sorted by Self Time shows it.'"
      [cause]="'Two problems in one map(): (1) users.find() is O(n) for each order; (2) dept.toUpperCase().split().reverse().join() creates throw-away arrays and strings for every row although the result is barely used.'"
      [steps]="steps">

      <div class="pf-row">
        <button class="pf-btn pf-bad" (click)="run()">Build report (heavy)</button>
      </div>
      <div class="pf-stat">{{ status }}</div>
      <div class="pf-log">@for (l of sample; track $index) { <div>{{ l }}</div> }</div>
    </app-perf-shell>
  `,
})
export class Issue04BottomUpComponent {
  private users: PUser[] = makeUsers(20000);
  private orders: POrder[] = makeOrders(3000, 20000);
  status = 'Not run yet';
  sample: string[] = [];

  steps = [
    'Performance → Record → click "Build report" → Stop.',
    'Select the Long Task, open the Bottom-Up tab at the bottom.',
    'Click "Self Time" column to sort descending.',
    'Top rows: Array.find (largest), then String split / reverse / join. These are the real cost.',
    'Call Tree tab shows the same time but grouped by caller (run → map → find).',
  ];

  run() {
    const { result, ms } = timed('BottomUp_heavy', () =>
      this.orders.map(o => {
        const u = this.users.find(x => x.id === o.userId);                 // ISSUE 1: O(n) → high self time
        const dept = u?.dept.toUpperCase().split('').reverse().join('');   // ISSUE 2: needless string churn
        return `${o.id}|${u?.name}|${dept}|${o.total}`;
      })
    );
    this.sample = result.slice(0, 5);
    this.status = `${result.length} rows in ${ms.toFixed(1)} ms`;
  }
}
