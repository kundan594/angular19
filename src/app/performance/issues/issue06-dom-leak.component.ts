import { Component } from '@angular/core';
import { PerfShellComponent } from '../shared/perf-shell.component';

// ISSUE (root cause): module-level array outlives the component. Even when you navigate away
// (component destroyed) the array still references the DOM nodes, so they can never be garbage collected.
const leakedNodes: HTMLDivElement[] = [];

@Component({
  selector: 'app-issue06-dom-leak',
  standalone: true,
  imports: [PerfShellComponent],
  template: `
    <app-perf-shell
      badge="06" panel="Memory" title="DOM node leak"
      [issue]="'Every click adds 500 hidden divs to document.body. They are invisible, so nobody notices, but DOM node count and memory only go up. Leaving this page does NOT clean them.'"
      [cause]="'document.body.appendChild(div) is done manually (outside Angular, so Angular never removes it) and the node is also kept in a module-level array. There is no ngOnDestroy that removes them.'"
      [steps]="steps">

      <div class="pf-row">
        <button class="pf-btn pf-bad" (click)="leak()">Leak 500 nodes</button>
        <button class="pf-btn" (click)="refresh()">Refresh count</button>
      </div>
      <div class="pf-stat">Leaked nodes held: {{ count }}  |  document.querySelectorAll('div').length = {{ totalDivs }}</div>
    </app-perf-shell>
  `,
})
export class Issue06DomLeakComponent {
  count = leakedNodes.length;
  totalDivs = document.querySelectorAll('div').length;

  steps = [
    'Performance → ⚙ settings → tick "Memory" → Record.',
    'Click "Leak 500 nodes" 4–5 times → Stop. The green "Nodes" line climbs like stairs and never drops.',
    'Navigate to another tab/page and come back: count is still there.',
    'Memory tab → Heap snapshot → filter "leaked-node" → all nodes still retained.',
    'Elements panel → Ctrl+F "leaked-node" → hidden divs at the end of <body>.',
  ];

  leak() {
    for (let i = 0; i < 500; i++) {
      const div = document.createElement('div');
      div.textContent = `leaked-node-${i}`;
      div.style.display = 'none';
      document.body.appendChild(div);   // ISSUE: manual DOM insert, never removed
      leakedNodes.push(div);            // ISSUE: strong reference keeps it alive
    }
    this.refresh();
  }

  refresh() {
    this.count = leakedNodes.length;
    this.totalDivs = document.querySelectorAll('div').length;
  }
  // ISSUE: no ngOnDestroy() → nothing removes the nodes.
}
