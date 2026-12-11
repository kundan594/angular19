import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';

interface ScenarioCard {
  path: string;
  badge: string;
  title: string;
  desc: string;
  icon: string;
  panel: string;
}

@Component({
  selector: 'app-debugger-hub',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './debugger-hub.component.html',
  styleUrls: ['./debugger-hub.component.css']
})
export class DebuggerHubComponent {

  cards: ScenarioCard[] = [
    {
      path: '/chromedebugger/scenario-a',
      badge: 'A',
      icon: '🖱',
      panel: 'Elements',
      title: 'Click Handler Not Firing',
      desc: '*ngIf timing, invisible overlay, stopPropagation() in ancestor'
    },
    {
      path: '/chromedebugger/scenario-b',
      badge: 'B',
      icon: '👆',
      panel: 'Elements',
      title: 'Click Fires Multiple Times',
      desc: 'addEventListener stacking, *ngFor without trackBy, modal lifecycle'
    },
    {
      path: '/chromedebugger/01-elements',
      badge: '01',
      icon: '🔎',
      panel: 'Elements',
      title: 'Duplicate Raw Event Listeners',
      desc: 'Manual addEventListener in ngOnInit with no removeEventListener cleanup'
    },
    {
      path: '/chromedebugger/02-console',
      badge: '02',
      icon: '⬛',
      panel: 'Console',
      title: 'Silent Error Swallow',
      desc: 'catchError swallows the error — spinner never stops, no UI feedback'
    },
    {
      path: '/chromedebugger/03-sources',
      badge: '03',
      icon: '🔴',
      panel: 'Sources',
      title: 'Off-by-One Crash in Async Callback',
      desc: '<= instead of < — TypeError thrown inside setTimeout, invisible without breakpoint'
    },
    {
      path: '/chromedebugger/04-network',
      badge: '04',
      icon: '🌐',
      panel: 'Network',
      title: 'HTTP Race — Stale Response Wins',
      desc: 'No switchMap: multiple in-flight requests, last arrival overwrites result'
    },
    {
      path: '/chromedebugger/05-performance',
      badge: '05',
      icon: '⚡',
      panel: 'Performance',
      title: 'O(n²) Long Task Blocks UI',
      desc: 'Nested loop on main thread — Long Task visible in Performance panel flame chart'
    },
    {
      path: '/chromedebugger/06-memory',
      badge: '06',
      icon: '🧠',
      panel: 'Memory',
      title: 'Leaked RxJS Subscription',
      desc: 'interval() never unsubscribed — heap snapshot shows retained SafeSubscriber'
    },
    {
      path: '/chromedebugger/07-application',
      badge: '07',
      icon: '🗄',
      panel: 'Application',
      title: 'Stale localStorage Token',
      desc: 'Expired token accepted without expiry check — tamper via Application panel'
    },
    {
      path: '/chromedebugger/08-race',
      badge: '08',
      icon: '🏎',
      panel: 'Network',
      title: 'Typeahead Race Condition',
      desc: 'Every keystroke fires a new request — no debounce, no cancellation'
    },
    {
      path: '/chromedebugger/09-angular',
      badge: '09',
      icon: '🅰',
      panel: 'Console',
      title: 'Detached Change Detector',
      desc: 'Data arrives but view never updates — use ng.getComponent() to diagnose'
    },
    {
      path: '/chromedebugger/10-lighthouse',
      badge: '10',
      icon: '🏠',
      panel: 'Lighthouse',
      title: 'Render-Blocking + Over-Fetching',
      desc: 'fib(42) blocks FCP; 100 posts fetched but only 5 shown — inflates LCP'
    }
  ];
}
