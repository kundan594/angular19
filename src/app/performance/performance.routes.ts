import { Routes } from '@angular/router';
import { PerformanceLayoutComponent } from './performance-layout.component';
import { PerformanceHubComponent } from './performance-hub.component';

// /performance            -> hub with all cards
// /performance/01-...     -> one issue page (lazy loaded, so each page's code is only loaded when opened)
export const PERFORMANCE_ROUTES: Routes = [
  {
    path: '',
    component: PerformanceLayoutComponent,
    children: [
      { path: '', component: PerformanceHubComponent },
      { path: '01-long-task',        loadComponent: () => import('./issues/issue01-long-task.component').then(m => m.Issue01LongTaskComponent) },
      { path: '02-template-fn',      loadComponent: () => import('./issues/issue02-template-fn.component').then(m => m.Issue02TemplateFnComponent) },
      { path: '03-change-detection', loadComponent: () => import('./issues/issue03-change-detection.component').then(m => m.Issue03ChangeDetectionComponent) },
      { path: '04-bottom-up',        loadComponent: () => import('./issues/issue04-bottom-up.component').then(m => m.Issue04BottomUpComponent) },
      { path: '05-call-tree',        loadComponent: () => import('./issues/issue05-call-tree.component').then(m => m.Issue05CallTreeComponent) },
      { path: '06-dom-leak',         loadComponent: () => import('./issues/issue06-dom-leak.component').then(m => m.Issue06DomLeakComponent) },
      { path: '07-heap-leak',        loadComponent: () => import('./issues/issue07-heap-leak.component').then(m => m.Issue07HeapLeakComponent) },
      { path: '08-listener-leak',    loadComponent: () => import('./issues/issue08-listener-leak.component').then(m => m.Issue08ListenerLeakComponent) },
      { path: '09-layout-thrash',    loadComponent: () => import('./issues/issue09-layout-thrash.component').then(m => m.Issue09LayoutThrashComponent) },
      { path: '10-no-trackby',       loadComponent: () => import('./issues/issue10-no-trackby.component').then(m => m.Issue10NoTrackbyComponent) },
      { path: '11-throttle-sort',    loadComponent: () => import('./issues/issue11-throttle-sort.component').then(m => m.Issue11ThrottleSortComponent) },
      { path: '12-pipeline',         loadComponent: () => import('./issues/issue12-pipeline.component').then(m => m.Issue12PipelineComponent) },
    ],
  },
];
