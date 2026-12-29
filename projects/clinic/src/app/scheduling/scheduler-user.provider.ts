import { Provider, inject } from '@angular/core';
import { AuthService } from '@clingrove/auth';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '@clingrove/scheduler';

/** The signed-in user's ID: the scheduling pages keep each user's preferences apart. */
export const SCHEDULER_USER_PROVIDER: Provider = {
  provide: SCHEDULER_USER_ID,
  useFactory: () => {
    const auth = inject(AuthService);
    return () => auth.user()?.id ?? null;
  },
};

/** The signed-in user's roles: they decide what the schedule page offers. */
export const SCHEDULER_ROLES_PROVIDER: Provider = {
  provide: SCHEDULER_USER_ROLES,
  useFactory: () => inject(AuthService).roles,
};
