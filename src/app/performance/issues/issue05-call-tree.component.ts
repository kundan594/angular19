import { Component, Injectable, inject } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';
import { PUser, POrder, makeOrders, makeUsers } from '../perf-data';
import { timed } from '../perf-timing';

// A deliberately layered call chain: component → service.loadReport → buildRows → enrich → Array.find
// The time is spent in the LAST function, but the user only sees the first one (the click).
@Injectable({ providedIn: 'root' })
export class ReportService {
  private users: PUser[] = makeUsers(20000);
  private orders: POrder[] = makeOrders(3000, 20000);

  loadReport(): string[] {
    return this.buildRows(this.orders);
  }

  private buildRows(orders: POrder[]): string[] {
    return orders.map(o => this.enrich(o));
  }

  private enrich(o: POrder): string {
    // ISSUE: the hot leaf. 3000 calls × up to 20 000 comparisons — ~70-90% of total click time.
    const u = this.users.find(x => x.id === o.userId);
    return `${o.id}-${u?.name}`;
  }
}

@Component({
  selector: 'app-issue05-call-tree',
  standalone: true,
  imports: [PerfShellComponent],
  template: `
    <app-perf-shell
      badge="05" panel="Performance" title="Deep call chain, one hot leaf"
      [issue]="'Clicking the button is slow but the component code looks tiny. The cost is hidden 4 calls deep in a service, so reading the source does not reveal it.'"
      [cause]="'ReportService.enrich() runs users.find() for each of 3000 orders. Because it is nested (loadReport → buildRows → enrich), only the Call Tree view shows the percentages per level.'"
      [steps]="steps">

      <div class="pf-row"><button class="pf-btn pf-bad" (click)="run()">Load report</button></div>
      <div class="pf-stat">{{ status }}</div>
    </app-perf-shell>
  `,
})
export class Issue05CallTreeComponent {
  private service = inject(ReportService);
  status = 'Not run yet';

  steps = [
    'Performance → Record → click "Load report" → Stop.',
    'Click the Long Task, open the Call Tree tab.',
    'Expand the tree: run → loadReport → buildRows → (map) → enrich → Array.find.',
    'Look at the Total % column: find sits at ~70-90% — that is the leaf to fix.',
    'Switch to Bottom-Up to confirm the same function is #1 in Self Time.',
  ];

  run() {
    const { result, ms } = timed('CallTree_report', () => this.service.loadReport());
    this.status = `${result.length} results in ${ms.toFixed(1)} ms`;
  }
}
