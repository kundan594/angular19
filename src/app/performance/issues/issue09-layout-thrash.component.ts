import { AfterViewInit, Component, ElementRef, ViewChild } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';

@Component({
  selector: 'app-issue09-layout-thrash',
  standalone: true,
  imports: [PerfShellComponent],
  template: `
    <app-perf-shell
      badge="09" panel="Performance" title="Forced synchronous layout (layout thrashing)"
      [issue]="'Resizing 400 boxes takes hundreds of ms and the FPS chart shows red gaps. The JS itself is tiny — the cost is the browser recalculating layout 400 times.'"
      [cause]="'The loop READS offsetHeight (forces the browser to compute layout now) and then WRITES style.height (invalidates layout) in every iteration. Read→write→read→write prevents the browser from batching, so layout runs once per box instead of once total.'"
      [steps]="steps">

      <div class="pf-row">
        <button class="pf-btn pf-bad" (click)="thrash()">Resize 400 boxes (thrash)</button>
        <button class="pf-btn" (click)="reset()">Reset</button>
      </div>
      <div class="pf-stat">{{ status }}</div>

      <div #host class="host"></div>
    </app-perf-shell>
  `,
  styles: [`.host { display:flex; flex-wrap:wrap; gap:2px; } :host ::ng-deep .tb { width: 30px; background:#93c5fd; height: 20px; }`],
})
export class Issue09LayoutThrashComponent implements AfterViewInit {
  @ViewChild('host', { static: true }) host!: ElementRef<HTMLDivElement>;
  status = 'Idle';

  steps = [
    'Performance → Record → click the button → Stop.',
    'FPS strip at top shows red bars (dropped frames).',
    'Main track: yellow script bar with MANY small purple "Layout" bars inside it, each marked "Forced reflow".',
    'Click a purple bar → Summary says "Layout forced ... by offsetHeight" and links to the line in code.',
    'Bottom-Up → group by Activity: Layout is a big share, not scripting.',
  ];

  ngAfterViewInit() { this.reset(); }

  reset() {
    this.host.nativeElement.innerHTML = '';
    for (let i = 0; i < 400; i++) {
      const d = document.createElement('div');
      d.className = 'tb';
      this.host.nativeElement.appendChild(d);
    }
    this.status = 'Ready';
  }

  thrash() {
    const boxes = Array.from(this.host.nativeElement.children) as HTMLElement[];
    const t0 = performance.now();
    performance.mark('thrash-start');
    for (const b of boxes) {
      const h = b.offsetHeight;          // ISSUE: READ  → forces layout
      b.style.height = (h + 10) + 'px';  // ISSUE: WRITE → invalidates layout, next read forces it again
    }
    performance.mark('thrash-end');
    performance.measure('layout_thrash', 'thrash-start', 'thrash-end');
    this.status = `${boxes.length} forced layouts in ${(performance.now() - t0).toFixed(1)} ms`;
  }
}
