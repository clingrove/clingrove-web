import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Subscription, finalize } from 'rxjs';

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
  /** The running request; a new one replaces it. */
  private request?: Subscription;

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
        untracked(() => this.load(centerId));
        onCleanup(() => this.request?.unsubscribe());
      }
    });
    // After each automatic refresh of the schedule, not beside it: one request at a time.
    effect(() => {
      if (this.schedule.refreshes() > 0) {
        untracked(() => {
          if (this.access.managesAbsences()) {
            this.load(this.schedule.centerId(), true);
          }
        });
      }
    });
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
  }

  /** A refresh that fails keeps the last count. */
  private load(centerId: string, refresh = false): void {
    this.request?.unsubscribe();
    this.schedule.readingRebooking.set(true);
    this.request = (
      refresh ? this.api.rebooking(centerId, { refresh }) : this.api.rebooking(centerId)
    )
      .pipe(finalize(() => this.schedule.readingRebooking.set(false)))
      .subscribe({
        next: (rebooking) => this._rebooking.set(rebooking),
        error: () => {
          if (!refresh) {
            this._rebooking.set(null);
          }
        },
      });
  }
}
