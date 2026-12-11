import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';

// Plain module counter (NOT bound to the template, so it cannot cause ExpressionChanged errors).
let rowChecks = 0;

// ISSUE (root cause): this child uses the DEFAULT change detection strategy.
// With Default, Angular re-checks it on every cycle even if its @Input never changed.
@Component({
  selector: 'app-cd-row',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Default,
  styles: [`:host { display: inline-block; width: 64px; margin: 2px; padding: 3px; font-size: 10px; background: #f1f5f9; border-radius: 4px; text-align: center; }`],
  template: `#{{ id }} · {{ cost() }}`,
})
export class CdRowComponent {
  @Input() id = 0;

  // ISSUE: a template-bound method that does real work; it is re-run for all 300 rows each cycle.
  cost(): number {
    rowChecks++;
    let s = 0;
    for (let i = 0; i < 40000; i++) { s += i % 7; }
    return s % 100;
  }
}

@Component({
  selector: 'app-issue03-change-detection',
  standalone: true,
  imports: [PerfShellComponent, CdRowComponent],
  template: `
    <app-perf-shell
      badge="03" panel="Performance" title="Default change detection re-checks everything"
      [issue]="'Moving the mouse over the grey area changes ONE number in the parent, yet all 300 child components are re-checked and their cost() re-executed. The page stutters.'"
      [cause]="'Parent has a (mousemove) listener → zone.js triggers change detection. Children use ChangeDetectionStrategy.Default and never receive changed inputs, but Default still walks every one of them each cycle (twice in dev mode).'"
      [steps]="steps">

      <div class="area" (mousemove)="moves = moves + 1">
        Move the mouse here — mouse moves: <b>{{ moves }}</b>
      </div>

      <div class="pf-row">
        <button class="pf-btn" (click)="snapshot = checks()">Read total cost() calls</button>
      </div>
      <div class="pf-stat">cost() executed so far: {{ snapshot }}</div>

      @for (n of rows; track n) { <app-cd-row [id]="n" /> }
    </app-perf-shell>
  `,
  styles: [`.area { background:#e2e8f0; border-radius:6px; padding:28px 12px; margin-bottom:12px; text-align:center; font-size:13px; }`],
})
export class Issue03ChangeDetectionComponent {
  moves = 0;
  snapshot = 0;
  rows = Array.from({ length: 300 }, (_, i) => i + 1);

  steps = [
    'Performance → Record → wave the mouse over the grey area for 2–3 s → Stop.',
    'Main track: dozens of tasks, each containing ApplicationRef.tick → refreshView.',
    'Zoom into one: cost() appears 300× (once per child) — all children were checked.',
    'Click "Read total cost() calls" before and after: it jumps by ~300 (×2 in dev) per mouse move.',
    'Console: ng.profiler.timeChangeDetection() → average ms per cycle is high.',
  ];

  checks() { return rowChecks; }
}
