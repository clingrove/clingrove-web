import { InjectionToken } from '@angular/core';

/**
 * The ID of the signed-in user, or null when it is not known. UI preferences are kept under it; the
 * app that loads the routes provides it, since this library does not know the login.
 */
export const SCHEDULER_USER_ID = new InjectionToken<() => string | null>('SCHEDULER_USER_ID');
