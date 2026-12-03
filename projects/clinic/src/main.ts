import { bootstrapApplication } from '@angular/platform-browser';
import { loadClingroveAuthConfig } from '@clingrove/auth';

import { appConfig } from './app/app.config';
import { App } from './app/app';

// assets/config.json is read at runtime, so the same image runs in every environment.
loadClingroveAuthConfig()
  .then((auth) => bootstrapApplication(App, appConfig(auth)))
  .catch((err) => console.error(err));
