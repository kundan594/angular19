import { CanMatchFn, RedirectCommand, Router, Routes } from '@angular/router';
import { EmployeesComponent } from './employees/employees.component';
import { ProductListComponent } from './products/product-list.component';
import { PostListComponent } from './posts/post-list.component';
import { CommentListComponent } from './comments/comment-list.component';
//import { TasksComponent } from './tasks/tasks.component';
import { NoTaskComponent } from './tasks/no-task/no-task.component';
import {
  UserTasksComponent,
  resolveTitle,
  resolveUserName,
} from './users/user-tasks/user-tasks.component';
import { NotFoundComponent } from './not-found/not-found.component';
//import { routes as userRoutes } from './users/users.routes';
import { inject } from '@angular/core';
import { AppComponent } from './investment/app.component';
import { AppComponent1 } from './statusApp/app.component';
import { AppComponent2 } from './lifecycle/app.component';
import { AppComponent3 } from './directives-deep-dive/app.component';
import { AppComponent4 } from './pipe-deep-dive/app.component';
import { AppComponent5 } from './serviceExample/app.component';
import { AppComponent6 } from './change-detection/app.component';
import { AppComponent7 } from './rxjs/app.component';
import { AppComponent8 } from './places/app.component';
import { AppComponent9 } from './forms/app/app.component';
import { IframeExampleComponent } from './iframe-example/iframe-example.component';
import { ChromedebuggerComponent } from './chromedebugger/chromedebugger.component';
import { DebuggerHubComponent } from './chromedebugger/debugger-hub.component';
import { ScenarioBComponent } from './chromedebugger/scenario-b/scenario-b.component';
import { PerfLabComponent } from './perf-lab/perf-lab.component';
import { DbgElementsComponent } from './chromedebugger/scenarios/dbg-elements.component';
import { DbgConsoleComponent } from './chromedebugger/scenarios/dbg-console.component';
import { DbgSourcesComponent } from './chromedebugger/scenarios/dbg-sources.component';
import { DbgNetworkComponent } from './chromedebugger/scenarios/dbg-network.component';
import { DbgPerformanceComponent } from './chromedebugger/scenarios/dbg-performance.component';
import { DbgMemoryComponent } from './chromedebugger/scenarios/dbg-memory.component';
import { DbgApplicationComponent } from './chromedebugger/scenarios/dbg-application.component';
import { DbgRaceComponent } from './chromedebugger/scenarios/dbg-race.component';
import { DbgAngularComponent } from './chromedebugger/scenarios/dbg-angular.component';
import { DbgLighthouseComponent } from './chromedebugger/scenarios/dbg-lighthouse.component';

const dummyCanMatch: CanMatchFn = (route, segments) => {
  const router = inject(Router);
  const shouldGetAccess = Math.random();
  if (shouldGetAccess < 1) {
    return true;
  }
  return new RedirectCommand(router.parseUrl('/unauthorized'));
};

export const routes: Routes = [
  { path: 'employees', redirectTo: 'employees', pathMatch: 'full' },
  { path: 'employees', component: EmployeesComponent },
  { path: 'products', component: ProductListComponent },
  { path: 'posts', component: PostListComponent },
  { path: 'comments', component: CommentListComponent },
  { path: 'invest', component: AppComponent },
  { path: 'status', component: AppComponent1 },
  { path: 'lifecycle', component: AppComponent2 },
  { path: 'directive', component: AppComponent3 },
  { path: 'pipe', component: AppComponent4 },
  { path: 'service', component: AppComponent5},
  { path: 'zone', component: AppComponent6},
  { path: 'rxjs', component: AppComponent7},
  { path: 'place', component: AppComponent8},
  { path: 'form', component: AppComponent9},
  { path: 'iframe', component: IframeExampleComponent},
  { path: 'chromedebugger', component: DebuggerHubComponent},
  { path: 'chromedebugger/scenario-a', component: ChromedebuggerComponent},
  { path: 'chromedebugger/scenario-b', component: ScenarioBComponent},
  { path: 'chromedebugger/01-elements',    component: DbgElementsComponent },
  { path: 'chromedebugger/02-console',     component: DbgConsoleComponent },
  { path: 'chromedebugger/03-sources',     component: DbgSourcesComponent },
  { path: 'chromedebugger/04-network',     component: DbgNetworkComponent },
  { path: 'chromedebugger/05-performance', component: DbgPerformanceComponent },
  { path: 'chromedebugger/06-memory',      component: DbgMemoryComponent },
  { path: 'chromedebugger/07-application', component: DbgApplicationComponent },
  { path: 'chromedebugger/08-race',        component: DbgRaceComponent },
  { path: 'chromedebugger/09-angular',     component: DbgAngularComponent },
  { path: 'chromedebugger/10-lighthouse',  component: DbgLighthouseComponent },
  { path: 'perf', component: PerfLabComponent },
  // Performance issues lab (lazy): hub at /performance, one page per issue at /performance/<id>
  { path: 'performance', loadChildren: () => import('./performance/performance.routes').then((m) => m.PERFORMANCE_ROUTES) },
  // E-commerce RxJS practice lab (lazy: its own providers/caches live only while on /shop)
  { path: 'shop', loadChildren: () => import('./ecommerce/shop.routes').then((m) => m.SHOP_ROUTES) },
  
  
  

  
  
  
  {
    path: '', // <your-domain>/
    component: NoTaskComponent,
    // redirectTo: '/users/u1',
    // pathMatch: 'full'
    title: 'No task selected',
  },
  {
    path: 'users/:userId', // <your-domain>/users/<uid>
    component: UserTasksComponent,
    loadChildren: () =>
      import('./users/users.routes').then((mod) => mod.routes),
    canMatch: [dummyCanMatch],
    data: {
      message: 'Hello!',
    },
    resolve: {
      userName: resolveUserName,
    },
    title: resolveTitle,
  },
  {
    path: '**',
    component: NotFoundComponent,
  },
];
