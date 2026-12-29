import { Provider, inject } from '@angular/core';
import { AuthService } from '@clingrove/auth';
import { SchedulerApi } from '@clingrove/scheduler';
import { FakeSchedulerApi } from '@clingrove/scheduler/testing';

/**
 * Local development only (fileReplacements in angular.json): scheduling-service does not exist
 * yet. In the browser console, `fakeScheduler.failNext('server')` makes the next call fail.
 */
export const SCHEDULER_API_PROVIDERS: Provider[] = [
  {
    provide: SchedulerApi,
    useFactory: () => {
      const auth = inject(AuthService);
      const fakeScheduler = new FakeSchedulerApi({
        viewer: () => ({ roles: auth.roles(), centerIds: auth.centerIds() }),
      });
      Object.assign(globalThis, { fakeScheduler });
      return fakeScheduler;
    },
  },
];
