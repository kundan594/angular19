import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PERF_ISSUES } from './performance-issues';

// Wrapper for the whole "Performance" tab: a sticky strip of links (one per issue) + outlet.
@Component({
  selector: 'app-performance-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  styles: [`
    .strip { position: sticky; top: 0; z-index: 5; display: flex; gap: 6px; flex-wrap: wrap; align-items: center;
             padding: 10px 20px; background: #0f172a; font-family: -apple-system, "Segoe UI", system-ui, sans-serif; }
    .strip a { color: #cbd5e1; text-decoration: none; font-size: 12px; font-weight: 600; padding: 4px 10px;
               border-radius: 12px; background: #1e293b; }
    .strip a:hover { background: #334155; }
    .strip a.active { background: #f97316; color: #fff; }
    .strip .home { background: #2563eb; color: #fff; }
  `],
  template: `
    <nav class="strip">
      <a class="home" routerLink="/performance" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">⚡ All issues</a>
      @for (i of issues; track i.path) {
        <a [routerLink]="i.path" routerLinkActive="active" [title]="i.title">{{ i.badge }}</a>
      }
    </nav>
    <router-outlet />
  `,
})
export class PerformanceLayoutComponent {
  issues = PERF_ISSUES;
}
