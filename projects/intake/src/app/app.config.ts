import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideClingroveI18n } from '@clingrove/i18n';
import { acceptLanguageInterceptor, problemDetailsInterceptor } from '@clingrove/ui';

import { routes } from './app.routes';

/**
 * Self check-in app (LLD-PAT-02 §5): public, no OIDC client and no auth guard. The only
 * credential is the intake session token, kept in memory by IntakeStore.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(
      withFetch(),
      withInterceptors([acceptLanguageInterceptor, problemDetailsInterceptor]),
    ),
    provideClingroveI18n(),
  ],
};
