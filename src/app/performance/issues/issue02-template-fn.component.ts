import { Component } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';
import { PUser, POrder, makeOrders, makeUsers } from '../perf-data';

@Component({
  selector: 'app-issue02-template-fn',
  standalone: true,
  imports: [PerfShellComponent],
  template: `
    <app-perf-shell
      badge="02" panel="Performance" title="O(n) function called from the template"
      [issue]="'Typing in the box (or moving the mouse) feels laggy. Nothing about the table changed, but every keystroke re-runs the lookup for all 500 rows.'"
      [cause]="'The template calls getUserName(o.userId). Angular cannot cache a method call, so it runs for every row on EVERY change detection (twice in dev mode: check + checkNoChanges). Inside, users.find() scans up to 20 000 users: 500 rows × ~10 000 comparisons ≈ 5M comparisons per keystroke.'"
      [steps]="steps">

      <input class="pf-input" placeholder="Type here — each keystroke triggers change detection…"
             (input)="term = $any($event.target).value" />
      <div class="pf-stat">You typed: "{{ term }}"  |  rows: {{ orders.length }}  |  users: {{ users.length }}</div>

      <div class="pf-scroll">
        <table class="pf-table">
          <thead><tr><th>Order</th><th>User</th><th>Product</th><th>Total</th></tr></thead>
          <tbody>
            @for (o of orders; track o.id) {
              <tr>
                <td>#{{ o.id }}</td>
                <!-- ISSUE: method call in template = runs on every CD for every row -->
                <td>{{ getUserName(o.userId) }}</td>
                <td>{{ o.product }}</td>
                <td>{{ o.total }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </app-perf-shell>
  `,
})
export class Issue02TemplateFnComponent {
  term = '';
  users: PUser[] = makeUsers(20000);
  orders: POrder[] = makeOrders(500, 20000);

  steps = [
    'Performance → Record → type ~10 characters in the input → Stop.',
    'You see many tasks, each one a full change detection (ApplicationRef.tick).',
    'Zoom into one task → under it: getUserName repeated 500× side by side (the "comb").',
    'Bottom-Up tab → sort by Self Time: Array.find (or Array.prototype.find) is at the top.',
    'Console: ng.profiler.timeChangeDetection() → high average ms per cycle.',
  ];

  getUserName(userId: number): string {
    // ISSUE: O(n) linear scan, called once per row per change detection.
    return this.users.find(u => u.id === userId)?.name ?? '?';
  }
}
