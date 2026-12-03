import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { ClingroveAuthConfig, apiTokenInterceptor, provideClingroveAuth } from '@clingrove/auth';
import { provideClingroveI18n } from '@clingrove/i18n';

import { routes } from './app.routes';

export function appConfig(auth: ClingroveAuthConfig): ApplicationConfig {
  return {
    providers: [
      provideBrowserGlobalErrorListeners(),
      provideZonelessChangeDetection(),
      provideRouter(routes),
      provideHttpClient(withFetch(), withInterceptors([apiTokenInterceptor])),
      provideClingroveI18n(),
      provideClingroveAuth(auth),
    ],
  };
}
