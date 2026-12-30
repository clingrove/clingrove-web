import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ClgBadge, ClgButton, ClgDialogService } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { RebookingAppointment } from '../data/scheduler.models';
import { RebookingDialog } from './rebooking-dialog';
import { RebookingStore } from './rebooking.store';
import { ScheduleStore } from './schedule.store';
import { WarningIcon } from './warning-icon';

/**
 * What needs rebooking in the center: a button that opens the list for whoever may see names, for
 * an org admin the count only. It is on the page twice, in the header and in the panel beside the
 * calendar, and the page shows one of them; the parent gives the layout with a class.
 */
@Component({
  selector: 'clg-rebooking-action',
  imports: [ClgBadge, ClgButton, TranslocoPipe, WarningIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rebooking(); as shown) {
      @let count = 'scheduler.schedule.rebooking.count' | transloco: { count: shown.count };
      @if (shown.appointments?.length) {
        <button
          clgButton
          class="max-lg:px-3 max-sm:gap-1.5 max-sm:px-2"
          variant="warning"
          type="button"
          aria-haspopup="dialog"
          [attr.data-testid]="ids().list"
          (click)="list(shown.appointments!)"
        >
          <clg-warning-icon class="size-4" />
          {{ count }}
        </button>
      } @else {
        <clg-badge
          [attr.data-testid]="ids().count"
          [tone]="shown.count > 0 ? 'warning' : 'neutral'"
        >
          {{ count }}
        </clg-badge>
      }
    }
  `,
})
export class RebookingAction {
  private readonly store = inject(ScheduleStore);
  private readonly dialogs = inject(ClgDialogService);

  /** Before the test ids of the second one on the page, so each is found alone. */
  readonly idPrefix = input('');

  protected readonly rebooking = inject(RebookingStore).rebooking;
  protected readonly ids = computed(() => ({
    list: `${this.idPrefix()}rebooking-list`,
    count: `${this.idPrefix()}rebooking-count`,
  }));

  protected list(appointments: readonly RebookingAppointment[]): void {
    this.dialogs
      .open<RebookingAppointment>(RebookingDialog, { data: appointments })
      .closed.subscribe((appointment) => {
        if (appointment) {
          this.store.openAppointment(appointment);
        }
      });
  }
}
