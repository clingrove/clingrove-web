import { Routes } from '@angular/router';
import { NO_ACCESS_PATH, roleGuard } from '@clingrove/auth';

import { DOCTOR, ORG_ADMIN, RECEPTIONIST } from './menu';

export const routes: Routes = [
  // Any signed-in user for now; signed-out users are sent to Keycloak.
  {
    path: '',
    pathMatch: 'full',
    canActivate: [roleGuard([])],
    loadComponent: () => import('./home/home').then((m) => m.Home),
  },
  {
    path: 'admin',
    canActivate: [roleGuard([ORG_ADMIN])],
    loadChildren: () => import('./admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    // Receptionists search and add Provisional patients; doctors only search (LLD-PAT-01 §4.4).
    // No patient data in this route: search values travel in POST bodies only.
    path: 'patients',
    canActivate: [roleGuard([RECEPTIONIST, DOCTOR])],
    loadComponent: () => import('./patients/patients-page').then((m) => m.PatientsPage),
  },
  {
    path: NO_ACCESS_PATH.slice(1),
    loadComponent: () => import('./no-access/no-access').then((m) => m.NoAccess),
  },
  { path: '**', redirectTo: '' },
];
