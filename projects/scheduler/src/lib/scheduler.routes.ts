import { Routes } from '@angular/router';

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
    loadComponent: () =>
      import('./configuration/configuration-page').then((m) => m.ConfigurationPage),
  },
];
