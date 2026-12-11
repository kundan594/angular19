import { Component, ViewEncapsulation, input } from '@angular/core';

// Presentation wrapper used by every issue page:
//   issue  -> what goes wrong
//   cause  -> which line of code creates it
//   steps  -> how to see it in Chrome DevTools
// The interactive demo is projected through <ng-content>.
@Component({
  selector: 'app-perf-shell',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  styleUrl: './perf-shell.component.css',
  template: `
    <section class="pf-shell">
      <div class="pf-head">
        <span class="pf-badge">{{ badge() }}</span>
        <span class="pf-panel" [attr.data-panel]="panel()">DevTools: {{ panel() }}</span>
        <h2>{{ title() }}</h2>
      </div>

      <div class="pf-box pf-issue"><b>🔴 Issue:</b> {{ issue() }}</div>
      <div class="pf-box pf-cause"><b>🧩 Code cause:</b> {{ cause() }}</div>

      <div class="pf-demo">
        <div class="pf-demo-title">LIVE DEMO</div>
        <ng-content />
      </div>

      <div class="pf-box pf-steps">
        <b>👀 See it in Chrome DevTools:</b>
        <ol>
          @for (s of steps(); track $index) { <li>{{ s }}</li> }
        </ol>
      </div>
    </section>
  `,
})
export class PerfShellComponent {
  badge = input.required<string>();
  panel = input.required<string>();
  title = input.required<string>();
  issue = input.required<string>();
  cause = input.required<string>();
  steps = input.required<string[]>();
}
