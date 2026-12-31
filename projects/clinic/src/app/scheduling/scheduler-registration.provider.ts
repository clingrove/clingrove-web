import { Provider, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SCHEDULER_COMPLETE_REGISTRATION } from '@clingrove/scheduler';

/**
 * "Complete registration" of a provisional walk-in opens this app's register page. Only the ID is
 * in the URL; the page asks for what it was not handed in memory.
 */
export const SCHEDULER_REGISTRATION_PROVIDER: Provider = {
  provide: SCHEDULER_COMPLETE_REGISTRATION,
  useFactory: () => {
    const router = inject(Router);
    return (patientId: string) => void router.navigate(['/patients', patientId, 'register']);
  },
};
