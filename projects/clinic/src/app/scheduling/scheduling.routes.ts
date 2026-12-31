import { Routes } from '@angular/router';
import { roleGuard } from '@clingrove/auth';
import { SCHEDULER_ROUTES } from '@clingrove/scheduler';

import { DOCTOR, ORG_ADMIN, RECEPTIONIST } from '../menu';
import { SCHEDULER_API_PROVIDERS } from './scheduler-api.provider';
import { SCHEDULER_CENTERS_PROVIDER } from './scheduler-centers.provider';
import { SCHEDULER_REGISTRATION_PROVIDER } from './scheduler-registration.provider';
import { SCHEDULER_ROLES_PROVIDER, SCHEDULER_USER_PROVIDER } from './scheduler-user.provider';

const PAGE_ROLES: Readonly<Record<string, string[]>> = {
  schedule: [RECEPTIONIST, DOCTOR, ORG_ADMIN],
  // Not for an org admin; one who is also a doctor gets in as a doctor.
  appointments: [RECEPTIONIST, DOCTOR],
  configuration: [ORG_ADMIN],
};

/** /scheduling: the scheduler library's pages, each with this app's role guard. */
export const SCHEDULING_ROUTES: Routes = [
  {
    path: '',
    // On the parent, so all pages share one SchedulerApi.
    providers: [
      SCHEDULER_API_PROVIDERS,
      SCHEDULER_CENTERS_PROVIDER,
      SCHEDULER_REGISTRATION_PROVIDER,
      SCHEDULER_ROLES_PROVIDER,
      SCHEDULER_USER_PROVIDER,
    ],
    children: SCHEDULER_ROUTES.map((route) => ({
      ...route,
      canActivate: [roleGuard(rolesOf(route.path ?? ''))],
    })),
  },
];

/** A new library page must get its roles here: without them it fails instead of being open. */
function rolesOf(path: string): string[] {
  const roles = PAGE_ROLES[path];
  if (!roles) {
    throw new Error(`No roles set for /scheduling/${path}`);
  }
  return roles;
}
