import { Routes } from '@angular/router';
import { NO_ACCESS_PATH, roleGuard } from '@clingrove/auth';

import { confirmLeaveGuard } from './organizations/wizard/leave-guard';

export const SUPER_USER = 'SUPER_USER';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'organizations' },
  {
    path: 'organizations',
    canActivate: [roleGuard([SUPER_USER])],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./organizations/organization-list').then((m) => m.OrganizationList),
      },
      {
        path: 'new',
        canDeactivate: [confirmLeaveGuard],
        loadComponent: () =>
          import('./organizations/wizard/organization-wizard').then((m) => m.OrganizationWizard),
      },
      {
        path: ':orgId/centers/new',
        loadComponent: () => import('./organizations/org-center-page').then((m) => m.OrgCenterPage),
      },
      {
        path: ':orgId/centers/:centerId',
        loadComponent: () => import('./organizations/org-center-page').then((m) => m.OrgCenterPage),
      },
      {
        path: ':orgId',
        loadComponent: () =>
          import('./organizations/organization-summary').then((m) => m.OrganizationSummaryPage),
      },
    ],
  },
  {
    path: NO_ACCESS_PATH.slice(1),
    loadComponent: () => import('./no-access/no-access').then((m) => m.NoAccess),
  },
  { path: '**', redirectTo: '' },
];
