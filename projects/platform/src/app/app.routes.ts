import { Routes } from '@angular/router';
import { NO_ACCESS_PATH, roleGuard } from '@clingrove/auth';

export const SUPER_USER = 'SUPER_USER';

export const routes: Routes = [
  {
    path: '',
    canActivate: [roleGuard([SUPER_USER])],
    loadComponent: () => import('./home/home').then((m) => m.Home),
  },
  {
    path: NO_ACCESS_PATH.slice(1),
    loadComponent: () => import('./no-access/no-access').then((m) => m.NoAccess),
  },
  { path: '**', redirectTo: '' },
];
