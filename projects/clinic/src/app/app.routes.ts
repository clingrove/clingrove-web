import { Routes } from '@angular/router';
import { roleGuard } from '@clingrove/auth';

export const routes: Routes = [
  // Any signed-in user for now; signed-out users are sent to Keycloak.
  {
    path: '',
    canActivate: [roleGuard([])],
    loadComponent: () => import('./home/home').then((m) => m.Home),
  },
  { path: '**', redirectTo: '' },
];
