import { Component, OnInit } from '@angular/core';
import { interval } from 'rxjs';
import { PerfShellComponent } from '../shared/perf-shell.component';

// Module-level counters so you can see the leak even after the component was destroyed.
const stats = { docClicks: 0, timerTicks: 0, rxTicks: 0, instances: 0 };

@Component({
  selector: 'app-issue08-listener-leak',
  standalone: true,
  imports: [PerfShellComponent],
  template: `
    <app-perf-shell
      badge="08" panel="Memory" title="Listener + timer leak"
      [issue]="'Each time you open this page, three more background jobs start and none of them stop when you leave. After 5 visits the page runs 5× the work: 5 click handlers, 5 timers, 5 rxjs streams.'"
      [cause]="'ngOnInit registers document.addEventListener, setInterval and interval().subscribe() but there is no ngOnDestroy / removeEventListener / clearInterval / unsubscribe. The callbacks capture this, so the whole destroyed component stays in memory too.'"
      [steps]="steps">

      <div class="pf-row"><button class="pf-btn" (click)="refresh()">Refresh numbers</button></div>
      <div class="pf-stat">
        Instances created: {{ s.instances }}<br />
        document click handlers fired: {{ s.docClicks }}  (click anywhere, count grows by #instances)<br />
        setInterval ticks: {{ s.timerTicks }}<br />
        rxjs interval ticks: {{ s.rxTicks }}
      </div>
    </app-perf-shell>
  `,
})
export class Issue08ListenerLeakComponent implements OnInit {
  s = stats;

  steps = [
    'Open this page, then go to another Performance page, then come back. Repeat 3–4 times.',
    'Click "Refresh numbers": "Instances created" = number of visits, ticks grow faster each visit.',
    'Elements → select <html> → Event Listeners tab → "click" under document shows several identical entries.',
    'Memory → Heap snapshot → filter "Issue08ListenerLeakComponent" → many instances still alive after navigation.',
    'Performance → Memory track: Listeners (orange) line only goes up.',
  ];

  ngOnInit() {
    stats.instances++;
    // ISSUE 1: listener on document, never removed
    document.addEventListener('click', () => { stats.docClicks++; });
    // ISSUE 2: timer never cleared
    setInterval(() => { stats.timerTicks++; }, 1000);
    // ISSUE 3: subscription never unsubscribed
    interval(1000).subscribe(() => { stats.rxTicks++; });
  }

  refresh() { /* click is enough: the template re-reads the shared counters */ }
}
