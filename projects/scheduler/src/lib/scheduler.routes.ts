import { Routes } from '@angular/router';

import type { ConfigurationPage } from './configuration/configuration-page';

/**
 * Scheduling pages, relative to the path the app mounts them on. They carry no role guards: the
 * app adds its own when it loads them.
 */
export const SCHEDULER_ROUTES: Routes = [
  {
    path: 'schedule',
    loadComponent: () => import('./schedule/schedule-page').then((m) => m.SchedulePage),
  },
  {
    path: 'appointments',
    loadComponent: () => import('./appointments/appointments-page').then((m) => m.AppointmentsPage),
  },
  {
    path: 'configuration',
    canDeactivate: [(page: ConfigurationPage) => page.canLeave()],
    loadComponent: () =>
      import('./configuration/configuration-page').then((m) => m.ConfigurationPage),
  },
];
