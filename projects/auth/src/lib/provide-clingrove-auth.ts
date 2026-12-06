import {
  EnvironmentProviders,
  inject,
  isDevMode,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import { LogLevel, provideAuth } from 'angular-auth-oidc-client';

import { ClingroveAuthConfig } from './auth-config';
import { AuthService } from './auth.service';

/**
 * Keycloak login for a Clingrove app: Authorization Code + PKCE, refresh tokens, silent renew.
 * Add apiTokenInterceptor to provideHttpClient(withInterceptors([...])) to send the token to /api/.
 */
export function provideClingroveAuth(config: ClingroveAuthConfig): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideAuth({
      config: {
        authority: config.authority,
        clientId: config.clientId,
        redirectUrl: config.redirectUrl,
        postLogoutRedirectUri: config.postLogoutRedirectUri,
        responseType: 'code',
        scope: 'openid profile email',
        silentRenew: true,
        useRefreshToken: true,
        renewTimeBeforeTokenExpiresInSeconds: 30,
        ignoreNonceAfterRefresh: true,
        autoUserInfo: false,
        // Don't let the library navigate to postLoginRoute after the login callback: it would
        // run the route guards inside checkAuth(), before AuthService.init() has loaded the
        // claims, so roleGuard sees a signed-out user and redirects to Keycloak again, in a
        // loop. The app's first navigation runs after init() (an app initializer) instead.
        triggerAuthorizationResultEvent: true,
        secureRoutes: [],
        logLevel: isDevMode() ? LogLevel.Warn : LogLevel.Error,
      },
    }),
    provideAppInitializer(() => inject(AuthService).init()),
  ]);
}
