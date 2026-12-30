import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ClgButton, ToastService } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { RebookingAction } from './rebooking-action';
import { SIDE_PANEL } from './schedule-layout';
import { ScheduleAccess } from './schedule-access';

/**
 * The header of the schedule page: what needs rebooking (on a wide screen it is under the month,
 * in the panel beside the calendar) and the main action, adding an appointment. The search for an
 * appointment is in the toolbar.
 */
@Component({
  selector: 'clg-schedule-actions',
  imports: [ClgButton, RebookingAction, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-10 flex-wrap items-center gap-3 max-lg:gap-2' },
  template: `
    <clg-rebooking-action class="contents" [class]="inPanel" />
    @if (access.addsAppointments()) {
      <button
        clgButton
        class="max-lg:px-3 max-sm:gap-1.5 max-sm:px-2"
        variant="primary"
        type="button"
        data-testid="add-appointment"
        (click)="add()"
      >
        <svg
          class="size-4 shrink-0"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M10 4v12M4 10h12" />
        </svg>
        {{ 'scheduler.schedule.add.action' | transloco }}
      </button>
    }
  `,
})
export class ScheduleActions {
  protected readonly access = inject(ScheduleAccess);
  /** With the panel, it is there on a wide screen. */
  protected readonly inPanel = SIDE_PANEL ? '2xl:hidden' : '';
  private readonly toasts = inject(ToastService);

  /** Booking is not built yet: the button says so instead of doing nothing. */
  protected add(): void {
    this.toasts.show({ messageKey: 'scheduler.schedule.add.notYet' });
  }
}
