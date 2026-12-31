import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ClgAlert, ClgButton, ClgDialog, ClgDialogService, ClgProgressBar } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { SchedulerApi } from '../data/scheduler-api';
import {
  AppointmentErrorCode,
  STALE_VERSION_CODE,
  appointmentErrorOf,
} from '../data/scheduler-errors';
import { AppointmentDetails, MoveAppointment } from '../data/scheduler.models';

/** A place of the appointment in words: the time is its start and end. */
export interface MovePlace {
  doctor: string;
  date: string;
  time: string;
}

export interface MoveAppointmentData {
  id: string;
  /** The version that was read; the HTTP API sends it as If-Match. */
  version: number;
  target: MoveAppointment;
  patient: string;
  from: MovePlace;
  to: MovePlace;
}

/**
 * Nothing: the appointment stays where it is. 'gone': it is no longer there. `refused`: the server
 * said why (an appointment error code, or a stale version).
 */
export type MoveAppointmentResult =
  | { moved: AppointmentDetails }
  | { refused: AppointmentErrorCode | typeof STALE_VERSION_CODE }
  | 'gone';

/** Pass the opener's injector: the app provides SchedulerApi on the route. */
export function openMoveAppointment(
  dialogs: ClgDialogService,
  injector: Injector,
  data: MoveAppointmentData,
) {
  return dialogs.open<MoveAppointmentResult, MoveAppointmentData>(MoveAppointmentDialog, {
    data,
    injector,
  });
}

/**
 * Asks before an appointment is moved: the doctor, the date and the time it has and the ones it
 * gets. Then one request, POST appointments/{id}/move with the version: never a cancel and a
 * booking.
 */
@Component({
  selector: 'clg-move-appointment-dialog',
  imports: [ClgAlert, ClgButton, ClgDialog, ClgProgressBar, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="scheduler.schedule.move.title">
      <form
        id="move-appointment-form"
        class="flex flex-col gap-4"
        novalidate
        data-testid="move-form"
        [attr.aria-busy]="saving()"
        (submit)="$event.preventDefault(); move()"
      >
        <p class="font-semibold break-words text-ink-900" data-testid="move-patient">
          {{ data.patient }}
        </p>
        @for (place of places; track place.id) {
          <section class="flex flex-col gap-2" [attr.aria-labelledby]="'move-' + place.id">
            <h3
              class="font-(family-name:--clg-font-body) text-sm font-semibold text-ink-700"
              [id]="'move-' + place.id"
            >
              {{ 'scheduler.schedule.move.' + place.id | transloco }}
            </h3>
            <dl
              class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-md border px-3 py-2"
              [class]="
                place.id === 'to' ? 'border-forest-200 bg-forest-50' : 'border-ink-200 bg-ink-50'
              "
            >
              <dt>{{ 'scheduler.schedule.details.doctor' | transloco }}</dt>
              <dd
                class="font-semibold break-words text-ink-900"
                [attr.data-testid]="'move-' + place.id + '-doctor'"
              >
                {{ place.value.doctor }}
              </dd>
              <dt>{{ 'scheduler.schedule.details.date' | transloco }}</dt>
              <dd class="text-ink-900" [attr.data-testid]="'move-' + place.id + '-date'">
                {{ place.value.date }}
              </dd>
              <dt>{{ 'scheduler.schedule.details.time' | transloco }}</dt>
              <dd
                class="text-ink-900 tabular-nums"
                [attr.data-testid]="'move-' + place.id + '-time'"
              >
                {{ place.value.time }}
              </dd>
            </dl>
          </section>
        }
        @if (failed()) {
          <clg-alert data-testid="move-failed">
            {{ 'scheduler.schedule.move.failed' | transloco }}
          </clg-alert>
        }
        @if (saving()) {
          <clg-progress-bar />
        }
      </form>
      <div clgDialogActions class="flex min-w-0 flex-wrap justify-end gap-2">
        <button clgButton type="button" data-testid="move-keep" (click)="ref.close()">
          {{ 'scheduler.schedule.move.keep' | transloco }}
        </button>
        <button
          clgButton
          variant="primary"
          type="submit"
          form="move-appointment-form"
          data-testid="move-confirm"
          [disabled]="saving()"
        >
          {{ 'scheduler.schedule.move.confirm' | transloco }}
        </button>
      </div>
    </clg-dialog>
  `,
})
export class MoveAppointmentDialog {
  protected readonly ref =
    inject<DialogRef<MoveAppointmentResult, MoveAppointmentDialog>>(DialogRef);
  protected readonly data = inject<MoveAppointmentData>(DIALOG_DATA);
  private readonly api = inject(SchedulerApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly places = [
    { id: 'from', value: this.data.from },
    { id: 'to', value: this.data.to },
  ] as const;
  protected readonly saving = signal(false);
  /** The server or the network failed: the choice stays, to try again. */
  protected readonly failed = signal(false);

  protected move(): void {
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    this.failed.set(false);
    this.api
      .moveAppointment(this.data.id, this.data.version, this.data.target)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (moved) => this.ref.close({ moved }),
        error: (error: unknown) => {
          this.saving.set(false);
          if (error instanceof HttpErrorResponse && error.status === 404) {
            this.ref.close('gone');
            return;
          }
          const refused = appointmentErrorOf(error);
          if (refused) {
            this.ref.close({ refused });
          } else {
            this.failed.set(true);
          }
        },
      });
  }
}
