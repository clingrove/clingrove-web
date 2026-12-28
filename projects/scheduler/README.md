# @clingrove/scheduler

Scheduling pages, exported as `SCHEDULER_ROUTES` (`schedule`, `configuration`) for an app to lazy load.

- May import `@clingrove/ui` and `@clingrove/i18n` only, never code from an app (checked by ESLint).
  The app that loads the routes adds the role guards.
- Texts are under `scheduler.*` in the app's `assets/i18n/{ar,en}.json`.

```bash
npx ng lint scheduler
npx ng test scheduler --watch=false
npm run build:libs   # optional: apps import the library from source
```
