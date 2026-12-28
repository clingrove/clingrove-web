import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { apiTokenInterceptor, provideClingroveAuth } from '@clingrove/auth';
import { provideClingroveI18n } from '@clingrove/i18n';
import { acceptLanguageInterceptor, problemDetailsInterceptor } from '@clingrove/ui';

import { routes } from './app.routes';
import { ClinicConfig, SCHEDULER_ENABLED } from './clinic-config';

export function appConfig(config: ClinicConfig): ApplicationConfig {
  return {
    providers: [
      provideBrowserGlobalErrorListeners(),
      provideZonelessChangeDetection(),
      { provide: SCHEDULER_ENABLED, useValue: config.schedulerEnabled },
      provideRouter(routes, withComponentInputBinding()),
      provideHttpClient(
        withFetch(),
        withInterceptors([
          acceptLanguageInterceptor,
          apiTokenInterceptor,
          problemDetailsInterceptor,
        ]),
      ),
      provideClingroveI18n(),
      provideClingroveAuth(config),
    ],
  };
}
