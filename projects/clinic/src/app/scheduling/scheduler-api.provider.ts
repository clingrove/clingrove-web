import { Provider } from '@angular/core';
import { HttpSchedulerApi, SchedulerApi } from '@clingrove/scheduler';

/** The development configuration replaces this file with scheduler-api.provider.dev.ts. */
export const SCHEDULER_API_PROVIDERS: Provider[] = [
  { provide: SchedulerApi, useExisting: HttpSchedulerApi },
];
