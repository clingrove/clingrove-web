import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';

import { SchedulerApi } from '../data/scheduler-api';
import { Rebooking } from '../data/scheduler.models';
import { ScheduleAccess } from './schedule-access';
import { ScheduleStore } from './schedule.store';

/**
 * What needs rebooking in the chosen center, provided by the page. Read with the center and again
 * whenever the schedule is, so it follows an absence at once. In memory only.
 */
@Injectable()
export class RebookingStore {
  private readonly api = inject(SchedulerApi);
  private readonly schedule = inject(ScheduleStore);
  private readonly access = inject(ScheduleAccess);

  private readonly _rebooking = signal<Rebooking | null>(null);
  /** null until it is read, and when it cannot be. */
  readonly rebooking = this._rebooking.asReadonly();

  constructor() {
    let shown = '';
    effect((onCleanup) => {
      const centerId = this.schedule.centerId();
      this.schedule.readings();
      if (centerId !== shown) {
        shown = centerId;
        this._rebooking.set(null);
      }
      if (centerId && this.access.managesAbsences()) {
        const request = untracked(() => this.load(centerId));
        onCleanup(() => request.unsubscribe());
      }
    });
  }

  private load(centerId: string): Subscription {
    return this.api.rebooking(centerId).subscribe({
      next: (rebooking) => this._rebooking.set(rebooking),
      error: () => this._rebooking.set(null),
    });
  }
}
