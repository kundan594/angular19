import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PERF_ISSUES } from './performance-issues';

// Landing page of the Performance tab: one card per issue, each links to its own page.
@Component({
  selector: 'app-performance-hub',
  standalone: true,
  imports: [RouterLink],
  styles: [`
    :host { display: block; background: #f8fafc; min-height: 100vh; font-family: -apple-system, "Segoe UI", system-ui, sans-serif; }
    .hero { background: #0f172a; color: #f1f5f9; padding: 30px 32px; }
    .hero h1 { margin: 0 0 4px; font-size: 24px; }
    .hero p { margin: 0; color: #94a3b8; font-size: 14px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 18px;
            max-width: 1100px; margin: 24px auto; padding: 0 24px 40px; }
    .card { display: flex; flex-direction: column; background: #fff; border: 1px solid #e2e8f0; border-radius: 10px;
            padding: 18px 20px; text-decoration: none; color: inherit; }
    .card:hover { border-color: #f97316; }
    .top { display: flex; justify-content: space-between; margin-bottom: 8px; }
    .badge { background: #1e293b; color: #fff; border-radius: 10px; padding: 2px 9px; font-size: 11px; font-weight: 700; }
    .panel { border-radius: 8px; padding: 2px 8px; font-size: 11px; font-weight: 600; background: #fff7ed; color: #9a3412; }
    .panel.Memory { background: #fce7f3; color: #9d174d; }
    .panel.Elements { background: #e0f2fe; color: #075985; }
    .icon { font-size: 26px; margin-bottom: 6px; }
    h3 { margin: 0 0 6px; font-size: 15px; }
    p.d { margin: 0 0 12px; font-size: 13px; color: #64748b; line-height: 1.5; flex: 1; }
    .open { align-self: flex-end; font-size: 13px; font-weight: 600; color: #f97316; }
  `],
  template: `
    <div class="hero">
      <h1>⚡ Angular Performance Lab</h1>
      <p>{{ issues.length }} real performance problems — reproduce each one and watch it in Chrome DevTools. No fixes included on purpose.</p>
    </div>
    <div class="grid">
      @for (i of issues; track i.path) {
        <a class="card" [routerLink]="i.path">
          <div class="top"><span class="badge">{{ i.badge }}</span><span class="panel" [class]="'panel ' + i.panel">{{ i.panel }}</span></div>
          <div class="icon">{{ i.icon }}</div>
          <h3>{{ i.title }}</h3>
          <p class="d">{{ i.symptom }}</p>
          <span class="open">Open →</span>
        </a>
      }
    </div>
  `,
})
export class PerformanceHubComponent {
  issues = PERF_ISSUES;
}
