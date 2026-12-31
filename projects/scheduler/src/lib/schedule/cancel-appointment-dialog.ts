import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ClgAlert,
  ClgButton,
  ClgCheckChip,
  ClgDialog,
  ClgDialogService,
  ClgProgressBar,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { SchedulerApi } from '../data/scheduler-api';
import {
  APPOINTMENT_ERRORS,
  STALE_VERSION_CODE,
  appointmentErrorOf,
} from '../data/scheduler-errors';
import { AppointmentDetails, CANCEL_REASONS, CancelReason } from '../data/scheduler.models';

export interface CancelAppointmentData {
  id: string;
  /** The version that was read; the HTTP API sends it as If-Match. */
  version: number;
  /** In words, as the details show them. */
  patient: string;
  doctor: string;
  date: string;
  time: string;
}

/**
 * Nothing: the appointment is kept. 'gone': it is no longer there. `refused`: someone else changed
 * it meanwhile (409 status-changed, 412), so the details have to be read again.
 */
export type CancelAppointmentResult =
  | { cancelled: AppointmentDetails }
  | { refused: typeof APPOINTMENT_ERRORS.statusChanged | typeof STALE_VERSION_CODE }
  | 'gone';

/** Pass the opener's injector: the app provides SchedulerApi on the route. */
export function openCancelAppointment(
  dialogs: ClgDialogService,
  injector: Injector,
  data: CancelAppointmentData,
) {
  return dialogs.open<CancelAppointmentResult, CancelAppointmentData>(CancelAppointmentDialog, {
    data,
    injector,
  });
}

/**
 * Asks before an appointment is cancelled: whose it is, and why. The reason is one of a fixed list,
 * none is chosen beforehand, and there is no free text. There is no undo, so the two buttons say
 * what they do: "Cancel appointment" and "Keep appointment", never a bare "Cancel".
 */
@Component({
  selector: 'clg-cancel-appointment-dialog',
  imports: [ClgAlert, ClgButton, ClgCheckChip, ClgDialog, ClgProgressBar, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="scheduler.schedule.details.cancel.title">
      <form
        id="cancel-appointment-form"
        class="flex flex-col gap-4"
        novalidate
        data-testid="cancel-form"
        [attr.aria-busy]="saving()"
        (submit)="$event.preventDefault(); cancel()"
      >
        <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
          <dt>{{ 'scheduler.schedule.details.cancel.patient' | transloco }}</dt>
          <dd class="font-semibold break-words text-ink-900" data-testid="cancel-patient">
            {{ data.patient }}
          </dd>
          <dt>{{ 'scheduler.schedule.details.doctor' | transloco }}</dt>
          <dd class="break-words text-ink-900" data-testid="cancel-doctor">{{ data.doctor }}</dd>
          <dt>{{ 'scheduler.schedule.details.date' | transloco }}</dt>
          <dd class="text-ink-900" data-testid="cancel-date">{{ data.date }}</dd>
          <dt>{{ 'scheduler.schedule.details.time' | transloco }}</dt>
          <dd class="text-ink-900 tabular-nums" data-testid="cancel-time">{{ data.time }}</dd>
        </dl>
        <div
          class="flex flex-col gap-2"
          role="radiogroup"
          aria-required="true"
          aria-labelledby="cancel-reason-label"
          data-testid="cancel-reasons"
          [attr.aria-invalid]="missing() ? 'true' : null"
          [attr.aria-describedby]="missing() ? 'cancel-reason-error' : null"
        >
          <span class="text-sm font-medium text-ink-700" id="cancel-reason-label">
            {{ 'scheduler.schedule.details.cancel.reason' | transloco }}
          </span>
          @for (item of reasons; track item) {
            <label clgCheckChip>
              <input
                type="radio"
                name="cancel-reason"
                data-testid="cancel-reason"
                [value]="item"
                [checked]="reason() === item"
                [disabled]="saving()"
                (change)="choose(item)"
              />
              <span>{{ 'scheduler.schedule.details.cancelReason.' + item | transloco }}</span>
            </label>
          }
          @if (missing()) {
            <p
              class="text-sm text-danger-700"
              id="cancel-reason-error"
              role="alert"
              data-testid="cancel-reason-error"
            >
              {{ 'scheduler.schedule.details.cancel.reasonRequired' | transloco }}
            </p>
          }
        </div>
        <p data-testid="cancel-warning">
          {{ 'scheduler.schedule.details.cancel.warning' | transloco }}
        </p>
        @if (failed()) {
          <clg-alert data-testid="cancel-failed">
            {{ 'scheduler.schedule.details.cancel.failed' | transloco }}
          </clg-alert>
        }
        @if (saving()) {
          <clg-progress-bar />
        }
      </form>
      <div clgDialogActions class="flex min-w-0 flex-wrap justify-end gap-2">
        <button clgButton type="button" data-testid="cancel-keep" (click)="ref.close()">
          {{ 'scheduler.schedule.details.cancel.keep' | transloco }}
        </button>
        <button
          clgButton
          variant="danger"
          type="submit"
          form="cancel-appointment-form"
          data-testid="cancel-confirm"
          [disabled]="saving()"
        >
          {{ 'scheduler.schedule.details.cancel.action' | transloco }}
        </button>
      </div>
    </clg-dialog>
  `,
})
export class CancelAppointmentDialog {
  protected readonly ref =
    inject<DialogRef<CancelAppointmentResult, CancelAppointmentDialog>>(DialogRef);
  protected readonly data = inject<CancelAppointmentData>(DIALOG_DATA);
  private readonly api = inject(SchedulerApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly reasons = CANCEL_REASONS;
  /** None until the user chooses one. */
  protected readonly reason = signal<CancelReason | null>(null);
  /** Asked to cancel without a reason. */
  protected readonly missing = signal(false);
  protected readonly saving = signal(false);
  /** The server or the network failed: the choice stays, to try again. */
  protected readonly failed = signal(false);

  protected choose(reason: CancelReason): void {
    this.reason.set(reason);
    this.missing.set(false);
  }

  protected cancel(): void {
    const reason = this.reason();
    if (this.saving()) {
      return;
    }
    if (!reason) {
      this.missing.set(true);
      this.host.nativeElement.querySelector<HTMLElement>('input[type="radio"]')?.focus();
      return;
    }
    this.saving.set(true);
    this.failed.set(false);
    this.api
      .cancelAppointment(this.data.id, this.data.version, reason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cancelled) => this.ref.close({ cancelled }),
        error: (error: unknown) => {
          this.saving.set(false);
          if (error instanceof HttpErrorResponse && error.status === 404) {
            this.ref.close('gone');
            return;
          }
          const code = appointmentErrorOf(error);
          if (code === APPOINTMENT_ERRORS.statusChanged || code === STALE_VERSION_CODE) {
            this.ref.close({ refused: code });
            return;
          }
          this.failed.set(true);
        },
      });
  }
}
