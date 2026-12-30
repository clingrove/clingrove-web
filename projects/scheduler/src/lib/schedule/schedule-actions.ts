import { ChangeDetectionStrategy, Component, Injector, inject } from '@angular/core';
import { ClgBadge, ClgButton, ClgDialogService } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { RebookingAppointment } from '../data/scheduler.models';
import { openFindAppointment } from './find-appointment-dialog';
import { RebookingDialog } from './rebooking-dialog';
import { RebookingStore } from './rebooking.store';
import { ScheduleAccess } from './schedule-access';
import { ScheduleStore } from './schedule.store';
import { WarningIcon } from './warning-icon';

/** The actions in the header of the schedule page: what needs rebooking, and the search. */
@Component({
  selector: 'clg-schedule-actions',
  imports: [ClgBadge, ClgButton, TranslocoPipe, WarningIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-10 flex-wrap items-center gap-3 max-lg:gap-2' },
  template: `
    @if (rebooking(); as shown) {
      @let count = 'scheduler.schedule.rebooking.count' | transloco: { count: shown.count };
      @if (shown.appointments?.length) {
        <button
          clgButton
          class="max-lg:px-3 max-sm:gap-1.5 max-sm:px-2"
          variant="accent"
          type="button"
          aria-haspopup="dialog"
          data-testid="rebooking-list"
          (click)="listRebooking(shown.appointments!)"
        >
          <clg-warning-icon class="size-4" />
          {{ count }}
        </button>
      } @else {
        <clg-badge data-testid="rebooking-count" [tone]="shown.count > 0 ? 'warning' : 'neutral'">
          {{ count }}
        </clg-badge>
      }
    }
    @if (access.findsAppointments()) {
      <button
        clgButton
        class="max-lg:px-3 max-sm:gap-1.5 max-sm:px-2"
        type="button"
        aria-haspopup="dialog"
        data-testid="find-appointment"
        (click)="find()"
      >
        {{ 'scheduler.schedule.find.action' | transloco }}
      </button>
    }
  `,
})
export class ScheduleActions {
  protected readonly access = inject(ScheduleAccess);
  private readonly store = inject(ScheduleStore);
  private readonly dialogs = inject(ClgDialogService);
  private readonly injector = inject(Injector);

  /** With the list for whoever may see names; for an org admin the count only. */
  protected readonly rebooking = inject(RebookingStore).rebooking;

  protected find(): void {
    openFindAppointment(this.dialogs, this.injector, {
      centers: this.store.centers() ?? [],
    }).closed.subscribe((appointment) => {
      if (appointment) {
        this.store.openAppointment(appointment);
      }
    });
  }

  protected listRebooking(appointments: readonly RebookingAppointment[]): void {
    this.dialogs
      .open<RebookingAppointment>(RebookingDialog, { data: appointments })
      .closed.subscribe((appointment) => {
        if (appointment) {
          this.store.openAppointment(appointment);
        }
      });
  }
}
