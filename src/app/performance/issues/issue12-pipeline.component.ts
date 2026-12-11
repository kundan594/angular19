import { Component } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';
import { PUser, POrder, makeOrders, makeUsers } from '../perf-data';
import { timed } from '../perf-timing';

@Component({
  selector: 'app-issue12-pipeline',
  standalone: true,
  imports: [PerfShellComponent],
  template: `
    <app-perf-shell
      badge="12" panel="Performance" title="Everything wrong in one pipeline"
      [issue]="'This is the typical &quot;before optimisation&quot; trace: one Long Task made of several small mistakes. Use it as the baseline to compare against after you fix things.'"
      [cause]="'Step order and data-structure choices: (1) sort BEFORE filter so we sort rows we later throw away; (2) users.find() per row = O(n); (3) split/reverse/join string churn per row; (4) object spread copies every order. Each step is wrapped in performance.measure so you can see it in the Timings row.'"
      [steps]="steps">

      <div class="pf-row"><button class="pf-btn pf-bad" (click)="run()">Run full pipeline</button></div>
      <div class="pf-stat">{{ status }}</div>
      <div class="pf-log">@for (t of stepTimes; track t) { <div>{{ t }}</div> }</div>
    </app-perf-shell>
  `,
})
export class Issue12PipelineComponent {
  private users: PUser[] = makeUsers(20000);
  private orders: POrder[] = makeOrders(5000, 20000);
  status = 'Not run yet';
  stepTimes: string[] = [];

  steps = [
    'Performance → CPU 4× slowdown → Record → click → Stop.',
    'Timings row shows four marks: sort, enrich, filter. Click each for its duration.',
    'Main track: one wide Long Task; Bottom-Up → Array.find first, then sort/split/join.',
    'Write down: Long Task ms, Array.find self time, total scripting time.',
    'These are your BEFORE numbers — fix the code and record again to compare.',
  ];

  run() {
    this.stepTimes = [];

    // ISSUE 1: sort the whole list first, filtering later throws half of it away.
    const sorted = timed('p1_sort', () => [...this.orders].sort((a, b) => a.total - b.total));
    this.stepTimes.push(`sort    ${sorted.ms.toFixed(1)} ms`);

    const enriched = timed('p2_enrich', () =>
      sorted.result.map(o => {
        const u = this.users.find(x => x.id === o.userId);            // ISSUE 2: O(n) per row
        const dept = u?.dept.split('').reverse().join('');            // ISSUE 3: needless string churn
        return { ...o, userName: u?.name, dept };                     // ISSUE 4: copies every row
      })
    );
    this.stepTimes.push(`enrich  ${enriched.ms.toFixed(1)} ms`);

    const filtered = timed('p3_filter', () => enriched.result.filter(o => o.total > 200));
    this.stepTimes.push(`filter  ${filtered.ms.toFixed(1)} ms`);

    const total = sorted.ms + enriched.ms + filtered.ms;
    this.status = `${filtered.result.length} rows, total ${total.toFixed(0)} ms` + (total > 50 ? '  ❌ Long Task' : '');
  }
}
