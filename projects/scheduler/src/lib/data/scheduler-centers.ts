import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';

/** A center the user may choose on the scheduling pages. */
export interface SchedulerCenter {
  id: string;
  nameAr: string;
  nameEn: string;
}

/**
 * The centers of the center picker, read again on every subscription. They belong to the
 * organization, not to scheduling-service, so the app that loads the routes provides them.
 */
export const SCHEDULER_CENTERS = new InjectionToken<Observable<readonly SchedulerCenter[]>>(
  'SCHEDULER_CENTERS',
);
