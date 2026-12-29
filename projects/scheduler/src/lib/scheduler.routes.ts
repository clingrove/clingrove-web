import { Routes } from '@angular/router';

import type { ConfigurationPage } from './configuration/configuration-page';

/**
 * Scheduling pages, relative to the path the app mounts them on. They carry no role checks: this
 * library does not know the app's roles, so the app adds its guards when it loads them.
 */
export const SCHEDULER_ROUTES: Routes = [
  {
    path: 'schedule',
    loadComponent: () => import('./schedule/schedule-page').then((m) => m.SchedulePage),
  },
  {
    path: 'configuration',
    canDeactivate: [(page: ConfigurationPage) => page.canLeave()],
    loadComponent: () =>
      import('./configuration/configuration-page').then((m) => m.ConfigurationPage),
  },
];
