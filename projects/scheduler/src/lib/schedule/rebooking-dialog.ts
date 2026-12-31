import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgBadge, ClgButton, ClgDialog, ClgDialogService, localName } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { dateLabel } from '../configuration/closed-dates';
import { rangeText } from '../configuration/week-hours';
import { RebookingAppointment } from '../data/scheduler.models';

export interface RebookingDialogData {
  appointments: readonly RebookingAppointment[];
  /** Whether the user may move it: the role service decides, the dialog does not see it. */
  moves: (appointment: RebookingAppointment) => boolean;
}

/** The chosen appointment: to look at on its day, or to move. */
export interface RebookingDialogResult {
  appointment: RebookingAppointment;
  move: boolean;
}

export function openRebookingDialog(dialogs: ClgDialogService, data: RebookingDialogData) {
  return dialogs.open<RebookingDialogResult, RebookingDialogData>(RebookingDialog, { data });
}

/**
 * The appointments of a center that need rebooking. Closes with the chosen one, to open its day or
 * to move it, or with nothing.
 */
@Component({
  selector: 'clg-rebooking-dialog',
  imports: [ClgBadge, ClgButton, ClgDialog, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="scheduler.schedule.rebooking.title">
      <ul
        class="flex max-h-[60vh] flex-col divide-y divide-ink-200 overflow-y-auto rounded-md border border-ink-200"
      >
        @for (item of items(); track item.appointment.id) {
          <li class="flex items-center gap-2 pe-2">
            <button
              type="button"
              class="flex min-w-0 flex-1 flex-col gap-1 px-3 py-2 text-start text-sm text-ink-700 hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700"
              data-testid="rebooking-item"
              (click)="ref.close({ appointment: item.appointment, move: false })"
            >
              <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span class="font-semibold text-ink-900" data-testid="rebooking-patient">{{
                  item.patient
                }}</span>
                <clg-badge tone="warning" data-testid="rebooking-reason">{{
                  'scheduler.schedule.rebooking.reason.' + item.appointment.reason | transloco
                }}</clg-badge>
              </span>
              <span class="flex flex-wrap gap-x-2 font-semibold text-ink-900">
                <span data-testid="rebooking-date">{{ item.date }}</span>
                <span class="tabular-nums" data-testid="rebooking-time">{{ item.time }}</span>
              </span>
              <span data-testid="rebooking-doctor">{{ item.doctor }}</span>
            </button>
            @if (item.moves) {
              <button
                clgButton
                class="shrink-0"
                type="button"
                data-testid="rebooking-move"
                [attr.aria-label]="
                  'scheduler.schedule.move.of' | transloco: { patient: item.patient }
                "
                (click)="ref.close({ appointment: item.appointment, move: true })"
              >
                {{ 'scheduler.schedule.move.action' | transloco }}
              </button>
            }
          </li>
        }
      </ul>
    </clg-dialog>
  `,
})
export class RebookingDialog {
  protected readonly ref = inject<DialogRef<RebookingDialogResult, RebookingDialog>>(DialogRef);
  private readonly data = inject<RebookingDialogData>(DIALOG_DATA);
  private readonly language = inject(LanguageService);

  protected readonly items = computed(() => {
    const language = this.language.language();
    return this.data.appointments.map((appointment) => ({
      appointment,
      moves: this.data.moves(appointment),
      patient: localName(
        { nameAr: appointment.patientNameAr, nameEn: appointment.patientNameEn },
        language,
      ),
      doctor: localName(
        { nameAr: appointment.doctorNameAr, nameEn: appointment.doctorNameEn },
        language,
      ),
      date: dateLabel(appointment.date, language),
      time: rangeText({ from: appointment.start, to: appointment.end }),
    }));
  });
}
