import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { NO_ACCESS_PATH, roleGuard } from '@clingrove/auth';

import { SCHEDULER_ENABLED } from './clinic-config';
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
    // Register a walk-in, or complete a Provisional (LLD-PAT-01 §4.1, §4.2): receptionists only.
    // Only the Provisional's id is in the URL; its name and mobile come in memory.
    path: 'patients/register',
    canActivate: [roleGuard([RECEPTIONIST])],
    loadComponent: () => import('./patients/register/register-page').then((m) => m.RegisterPage),
  },
  {
    // Printable check-in QR of the receptionist's active centers (LLD-PAT-03 §6, §7). Before
    // patients/:id so "check-in-qr" is not read as a patient id.
    path: 'patients/check-in-qr',
    canActivate: [roleGuard([RECEPTIONIST])],
    loadComponent: () =>
      import('./patients/check-in-qr/check-in-qr-page').then((m) => m.CheckInQrPage),
  },
  {
    path: 'patients/:id/register',
    canActivate: [roleGuard([RECEPTIONIST])],
    loadComponent: () => import('./patients/register/register-page').then((m) => m.RegisterPage),
  },
  {
    // Patient detail (LLD-PAT-03 §7): receptionists edit; doctors read only. Only the id in the URL.
    path: 'patients/:id',
    canActivate: [roleGuard([RECEPTIONIST, DOCTOR])],
    loadComponent: () =>
      import('./patients/detail/patient-detail-page').then((m) => m.PatientDetailPage),
  },
  {
    // Receptionists search and add Provisional patients; doctors only search (LLD-PAT-01 §4.4).
    // No patient data in this route: search values travel in POST bodies only.
    path: 'patients',
    canActivate: [roleGuard([RECEPTIONIST, DOCTOR])],
    loadComponent: () => import('./patients/patients-page').then((m) => m.PatientsPage),
  },
  {
    // Scheduler library, behind the schedulerEnabled flag: off, the path does not match and its
    // chunk is never loaded. The roles differ per page, so the guards are on the child routes.
    path: 'scheduling',
    canMatch: [() => inject(SCHEDULER_ENABLED)],
    loadChildren: () => import('./scheduling/scheduling.routes').then((m) => m.SCHEDULING_ROUTES),
  },
  {
    // Phone side of the desk ID scan (LLD-PAT-01 §4.3): public, no login. The pairing token in
    // the URL only allows uploading two photos to its scan session. Shown without the shell.
    path: 'scan/:token',
    loadComponent: () => import('./scan/scan-page').then((m) => m.ScanPage),
  },
  {
    path: NO_ACCESS_PATH.slice(1),
    loadComponent: () => import('./no-access/no-access').then((m) => m.NoAccess),
  },
  { path: '**', redirectTo: '' },
];
