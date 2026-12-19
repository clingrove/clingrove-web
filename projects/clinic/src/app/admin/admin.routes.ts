import { Routes } from '@angular/router';

import { uuidIdGuard } from './uuid-id.guard';

/** /admin: Org Admin screens (LLD-TA-01 §14.2). The parent route checks ORG_ADMIN. */
export const ADMIN_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'profile' },
  {
    path: 'profile',
    loadComponent: () => import('./profile/profile-page').then((m) => m.ProfilePage),
  },
  {
    path: 'specialties',
    loadComponent: () => import('./specialties/specialties-page').then((m) => m.SpecialtiesPage),
  },
  {
    path: 'centers',
    loadComponent: () => import('./centers/centers-page').then((m) => m.CentersPage),
  },
  // The Org Admin no longer creates centers (CLG-232): "new" and any id that is not a UUID go
  // back to the list, before CenterForm loads. Specialties have no :id route (read-only).
  { path: 'centers/new', redirectTo: 'centers' },
  {
    path: 'centers/:id',
    canMatch: [uuidIdGuard('/admin/centers')],
    loadComponent: () => import('./centers/center-form').then((m) => m.CenterForm),
  },
  {
    path: 'doctors',
    loadComponent: () => import('./doctors/doctors-page').then((m) => m.DoctorsPage),
  },
  {
    path: 'doctors/new',
    loadComponent: () => import('./doctors/doctor-form').then((m) => m.DoctorForm),
  },
  {
    path: 'doctors/:id',
    loadComponent: () => import('./doctors/doctor-form').then((m) => m.DoctorForm),
  },
  {
    // Receptionists and their logins (tenant-admin, LLD-PAT-03 §6).
    path: 'staff',
    loadComponent: () => import('./staff/staff-page').then((m) => m.StaffPage),
  },
  {
    // patient-service clinic settings (LLD-PAT-03 §6): the page reads `kind` from the data.
    path: 'payers',
    data: { kind: 'payers' },
    loadComponent: () => import('./settings/settings-list-page').then((m) => m.SettingsListPage),
  },
  {
    path: 'referral-sources',
    data: { kind: 'referral-sources' },
    loadComponent: () => import('./settings/settings-list-page').then((m) => m.SettingsListPage),
  },
  {
    path: 'check-in-qr',
    loadComponent: () =>
      import('./check-in-qr/check-in-qr-admin-page').then((m) => m.CheckInQrAdminPage),
  },
];
