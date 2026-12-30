import { Provider } from '@angular/core';
import { HttpSchedulerApi, PatientLookup, SchedulerApi } from '@clingrove/scheduler';

import { PatientsApiLookup } from './patients-api-lookup';

/** The development configuration replaces this file with scheduler-api.provider.dev.ts. */
export const SCHEDULER_API_PROVIDERS: Provider[] = [
  { provide: SchedulerApi, useExisting: HttpSchedulerApi },
  { provide: PatientLookup, useExisting: PatientsApiLookup },
];
