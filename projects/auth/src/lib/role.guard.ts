import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from './auth.service';

export const NO_ACCESS_PATH = '/no-access';

/**
 * Signed-out users are sent to Keycloak. Signed-in users pass if `roles` is empty or they have
 * at least one of them; otherwise they land on `noAccessPath`.
 */
export function roleGuard(roles: string[], noAccessPath = NO_ACCESS_PATH): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    if (!auth.isAuthenticated()) {
      auth.login();
      return false;
    }
    if (roles.length === 0 || roles.some((role) => auth.hasRole(role))) {
      return true;
    }
    return inject(Router).parseUrl(noAccessPath);
  };
}
