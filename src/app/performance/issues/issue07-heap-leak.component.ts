import { Component } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';

@Component({
  selector: 'app-issue07-heap-leak',
  standalone: true,
  imports: [PerfShellComponent],
  template: `
    <app-perf-shell
      badge="07" panel="Memory" title="JS heap keeps climbing"
      [issue]="'The healthy button shows the normal sawtooth (memory rises, GC drops it). The leaking button makes a straight staircase that never comes down — the tab gets heavier until it crashes.'"
      [cause]="'The leak button pushes 20 arrays × 50 000 numbers (~8 MB) into window.__perfLabLeak. A global is always reachable, so GC can never free it. The healthy button only keeps the last 5 arrays, so older ones are collectable.'"
      [steps]="steps">

      <div class="pf-row">
        <button class="pf-btn" (click)="healthy()">✅ Healthy (sawtooth)</button>
        <button class="pf-btn pf-bad" (click)="leak()">❌ Leak 20 × 50k</button>
      </div>
      <div class="pf-stat">{{ status }}</div>
    </app-perf-shell>
  `,
})
export class Issue07HeapLeakComponent {
  status = 'Idle';

  steps = [
    'Performance → ⚙ → tick "Memory" → Record.',
    'Click "Healthy" 5× — the blue JS Heap line goes up then down (sawtooth).',
    'Click "Leak" 5× — the line rises in steps and stays high even after you click the 🗑 (Collect garbage) button.',
    'Console: window.__perfLabLeak → you can see the retained arrays.',
    'Memory tab → Heap snapshot → look for "(array)" with large Retained Size → Retainers show "window".',
  ];

  healthy() {
    let keep: number[][] = [];
    for (let i = 0; i < 50; i++) {
      keep.push(new Array(10000).fill(i));
      if (keep.length > 5) keep = keep.slice(-5); // old arrays become garbage
    }
    this.status = 'Created 50 arrays, kept 5 → GC can free the rest';
  }

  leak() {
    const w = window as any;
    w.__perfLabLeak = w.__perfLabLeak ?? [];
    for (let i = 0; i < 20; i++) {
      w.__perfLabLeak.push(new Array(50000).fill(i)); // ISSUE: global reference → never garbage collected
    }
    this.status = `Leaked arrays held on window: ${w.__perfLabLeak.length}`;
  }
}
