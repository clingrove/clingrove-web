import { bootstrapApplication } from '@angular/platform-browser';

import { appConfig } from './app/app.config';
import { App } from './app/app';

// No login and no runtime config: the check-in app only calls /api/v1/public/intake on its own origin.
bootstrapApplication(App, appConfig).catch((err) => console.error(err));
