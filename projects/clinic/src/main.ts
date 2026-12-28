import { bootstrapApplication } from '@angular/platform-browser';

import { appConfig } from './app/app.config';
import { App } from './app/app';
import { loadClinicConfig } from './app/clinic-config';

// assets/config.json is read at runtime, so the same image runs in every environment.
loadClinicConfig()
  .then((config) => bootstrapApplication(App, appConfig(config)))
  .catch((err) => console.error(err));
