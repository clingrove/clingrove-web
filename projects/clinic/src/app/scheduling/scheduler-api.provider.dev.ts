import { Provider, inject } from '@angular/core';
import { AuthService } from '@clingrove/auth';
import { PatientLookup, SchedulerApi } from '@clingrove/scheduler';
import {
  FakePatientLookup,
  FakePatients,
  FakeSchedulerApi,
  FakeViewer,
} from '@clingrove/scheduler/testing';

/** One set of patients for both fakes: a patient added by the lookup can be booked. */
const patients = new FakePatients();

function viewerOf(auth: AuthService): () => FakeViewer {
  return () => ({ roles: auth.roles(), centerIds: auth.centerIds() });
}

/**
 * Local development only (fileReplacements in angular.json): scheduling-service does not exist
 * yet, and the fake appointments are for the fake patients. In the browser console,
 * `fakeScheduler.failNext('server')` makes the next call fail.
 */
export const SCHEDULER_API_PROVIDERS: Provider[] = [
  {
    provide: SchedulerApi,
    useFactory: () => {
      const fakeScheduler = new FakeSchedulerApi({
        viewer: viewerOf(inject(AuthService)),
        patients,
      });
      Object.assign(globalThis, { fakeScheduler });
      return fakeScheduler;
    },
  },
  {
    provide: PatientLookup,
    useFactory: () => new FakePatientLookup({ viewer: viewerOf(inject(AuthService)), patients }),
  },
];
