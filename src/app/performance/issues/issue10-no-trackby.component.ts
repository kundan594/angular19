import { Component, Input, OnDestroy } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';
import { POrder, makeOrders } from '../perf-data';

// Counters shown in the UI. Rows increment them from their constructor / ngOnDestroy.
const counts = { created: 0, destroyed: 0 };

@Component({
  selector: 'app-nt-row',
  standalone: true,
  styles: [`:host { display:block; padding: 1px 8px; font-size: 12px; border-bottom: 1px solid #f1f5f9; }`],
  template: `#{{ order.id }} · {{ order.product }} · {{ order.total }} · {{ order.status }}`,
})
export class NtRowComponent implements OnDestroy {
  @Input() order!: POrder;
  constructor() { counts.created++; }
  ngOnDestroy() { counts.destroyed++; }
}

@Component({
  selector: 'app-issue10-no-trackby',
  standalone: true,
  imports: [PerfShellComponent, NtRowComponent],
  template: `
    <app-perf-shell
      badge="10" panel="Elements" title="List re-creates every DOM row"
      [issue]="'Clicking Refresh changes nothing visible, yet all 1500 rows are destroyed and rebuilt. The browser does 1500× create + destroy work and any focus / scroll / selection state in rows is lost.'"
      [cause]="'The &#64;for uses track o (object identity). The refresh builds brand-new objects with the same ids (like a fresh HTTP response). Identity changed, so Angular thinks every item is new. A stable key (o.id) would tell Angular it is the same row.'"
      [steps]="steps">

      <div class="pf-row">
        <button class="pf-btn pf-bad" (click)="refresh()">Refresh from "server"</button>
      </div>
      <div class="pf-stat">Row components created: {{ c.created }}  |  destroyed: {{ c.destroyed }}  |  alive: {{ c.created - c.destroyed }}</div>

      <div class="pf-scroll">
        <!-- ISSUE: track by object identity → every refresh = full DOM rebuild -->
        @for (o of orders; track o) {
          <app-nt-row [order]="o" />
        }
      </div>
    </app-perf-shell>
  `,
})
export class Issue10NoTrackbyComponent {
  c = counts;
  orders: POrder[] = makeOrders(1500, 1000);

  steps = [
    'Elements panel: select one <app-nt-row>, right-click → Break on → Node removal (optional).',
    'Select the row, then click "Refresh": the selected element disappears — it was replaced, not updated.',
    'Performance → Record → click Refresh → Stop: Main track shows long "Recalculate Style / Layout / Update Layer Tree" after the script.',
    'Compare "created" and "destroyed" counters: both jump by 1500 per click.',
    'Elements → Ctrl+F: node highlights flash (purple in Rendering → Paint flashing).',
  ];

  refresh() {
    // Simulates a new HTTP response: same data, NEW object instances.
    this.orders = this.orders.map(o => ({ ...o }));
  }
}
