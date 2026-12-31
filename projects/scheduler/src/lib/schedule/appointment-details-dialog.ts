import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgConfirmService,
  ClgDialog,
  ClgDialogService,
  ClgProgressBar,
  ToastService,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, of } from 'rxjs';

import { dateLabel } from '../configuration/closed-dates';
import { rangeText } from '../configuration/week-hours';
import { SCHEDULER_COMPLETE_REGISTRATION } from '../data/patient-lookup';
import { SchedulerApi } from '../data/scheduler-api';
import { SchedulerCenter } from '../data/scheduler-centers';
import { appointmentErrorOf } from '../data/scheduler-errors';
import {
  AppointmentDetails,
  AppointmentType,
  LocalDate,
  LocalTime,
  ScheduleDoctor,
  ScheduleSpecialty,
} from '../data/scheduler.models';
import { openCancelAppointment } from './cancel-appointment-dialog';
import { RebookingBadge } from './rebooking-badge';
import { ScheduleAccess } from './schedule-access';
import { ScheduleStore } from './schedule.store';

export interface AppointmentDetailsData {
  id: string;
  /** For the names: the details have IDs only. */
  centers: readonly SchedulerCenter[];
  doctors: readonly ScheduleDoctor[];
  specialties: readonly ScheduleSpecialty[];
  /** Outside the calendar there is nowhere to choose a new place: "Move" is not offered. */
  noMove?: boolean;
  /** Called after every change, also while the dialog stays open: the opener reads its list again. */
  changed?: () => void;
}

/** Where a cancelled appointment was: its first slot is free again. */
export interface FreedSlot {
  doctorId: string;
  date: LocalDate;
  start: LocalTime;
}

/**
 * 'gone': the appointment is no longer there. `cancelled`: it was cancelled here. Either way the
 * calendar has to be read again. `move`: "Move" was pressed, with the details as they were read.
 */
export type AppointmentDetailsResult =
  'gone' | { cancelled: FreedSlot } | { move: AppointmentDetails };

/**
 * Closes with 'gone', with what was cancelled, or with nothing. Pass the opener's injector: the page provides the store and
 * the role service, and the app provides SchedulerApi on the route; a dialog sees none by itself.
 * The opener gives the focus back to the card, so the CDK does not.
 */
export function openAppointmentDetails(
  dialogs: ClgDialogService,
  injector: Injector,
  data: AppointmentDetailsData,
) {
  return dialogs.open<AppointmentDetailsResult, AppointmentDetailsData>(AppointmentDetailsDialog, {
    data,
    injector,
    restoreFocus: false,
  });
}

/**
 * One appointment, read with GET appointments/{id}, and what the user may do with it: the desk
 * marks today's booked appointment as arrived and moves or cancels a booked one of today or later,
 * a doctor only reads. Never a visit reason and never
 * more of the mobile than its last three digits: the server sends neither. What is shown lives in
 * this component only and is gone when the dialog closes.
 */
@Component({
  selector: 'clg-appointment-details-dialog',
  imports: [
    ClgAlert,
    ClgBadge,
    ClgButton,
    ClgDialog,
    ClgProgressBar,
    RebookingBadge,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="scheduler.schedule.details.title">
      <div class="flex flex-col gap-4" data-testid="details" [attr.aria-busy]="busy()">
        @if (busy()) {
          <clg-progress-bar data-testid="details-loading" />
        }
        @if (shown(); as item) {
          <div class="flex flex-col gap-1">
            <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span
                class="min-w-0 text-base font-semibold break-words text-ink-900"
                data-testid="details-patient"
                >{{ item.patient }}</span
              >
              @if (item.patientStatus !== 'REGISTERED') {
                <clg-badge
                  data-testid="details-patient-status"
                  [tone]="item.patientStatus === 'PROVISIONAL' ? 'warning' : 'neutral'"
                  >{{
                    'scheduler.schedule.book.patient.status.' + item.patientStatus | transloco
                  }}</clg-badge
                >
              }
            </p>
            <p data-testid="details-mobile">
              {{ 'scheduler.schedule.find.mobile' | transloco: { digits: item.mobileLast3 } }}
            </p>
          </div>
          <p class="flex flex-wrap items-center gap-2">
            <clg-badge
              data-testid="details-status"
              [attr.data-status]="item.status"
              [tone]="
                item.status === 'ARRIVED'
                  ? 'success'
                  : item.status === 'CANCELLED'
                    ? 'neutral'
                    : 'info'
              "
              >{{ 'scheduler.schedule.details.status.' + item.status | transloco }}</clg-badge
            >
            @if (item.walkIn) {
              <clg-badge data-testid="details-walk-in">{{
                'scheduler.schedule.details.walkIn' | transloco
              }}</clg-badge>
            }
            @if (item.needsRebooking) {
              <clg-rebooking-badge data-testid="details-rebooking" />
            }
          </p>
          <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
            <dt>{{ 'scheduler.schedule.details.date' | transloco }}</dt>
            <dd class="font-semibold text-ink-900" data-testid="details-date">{{ item.date }}</dd>
            <dt>{{ 'scheduler.schedule.details.time' | transloco }}</dt>
            <dd class="font-semibold text-ink-900 tabular-nums" data-testid="details-time">
              {{ item.time }}
            </dd>
            <dt>{{ 'scheduler.schedule.details.doctor' | transloco }}</dt>
            <dd class="break-words text-ink-900" data-testid="details-doctor">
              {{ item.doctor }}
            </dd>
            @if (item.specialty) {
              <dt>{{ 'scheduler.schedule.details.specialty' | transloco }}</dt>
              <dd class="break-words text-ink-900" data-testid="details-specialty">
                {{ item.specialty }}
              </dd>
            }
            @if (item.center) {
              <dt>{{ 'scheduler.schedule.details.center' | transloco }}</dt>
              <dd class="break-words text-ink-900" data-testid="details-center">
                {{ item.center }}
              </dd>
            }
            @if (item.type) {
              <dt>{{ 'scheduler.schedule.details.type' | transloco }}</dt>
              <dd class="break-words text-ink-900" data-testid="details-type">{{ item.type }}</dd>
            }
            @if (item.cancelReason) {
              <dt>{{ 'scheduler.schedule.details.cancelReason.label' | transloco }}</dt>
              <dd class="break-words text-ink-900" data-testid="details-cancel-reason">
                {{ 'scheduler.schedule.details.cancelReason.' + item.cancelReason | transloco }}
              </dd>
            }
          </dl>
        } @else if (failed()) {
          <clg-alert data-testid="details-error">
            {{ 'scheduler.schedule.details.loadFailed' | transloco }}
          </clg-alert>
          <div>
            <button clgButton type="button" data-testid="details-retry" (click)="load()">
              {{ 'scheduler.configuration.retry' | transloco }}
            </button>
          </div>
        }
      </div>
      <!-- The actions of the appointment, by role and status. -->
      <div
        clgDialogActions
        class="flex min-w-0 flex-wrap justify-end gap-2"
        data-testid="details-actions"
      >
        @if (shown(); as item) {
          @if (item.completesRegistration) {
            <button
              clgButton
              type="button"
              data-testid="details-complete"
              [attr.data-patient-id]="item.patientId"
              (click)="completeRegistration(item.patientId)"
            >
              {{ 'scheduler.schedule.walkIn.complete' | transloco }}
            </button>
          }
          @if (item.moves) {
            <!-- Closes the dialog: the new place is chosen on the calendar. -->
            <button
              clgButton
              type="button"
              data-testid="details-move"
              [disabled]="busy()"
              (click)="move()"
            >
              {{ 'scheduler.schedule.move.action' | transloco }}
            </button>
          }
          @if (item.cancels) {
            <button
              clgButton
              variant="danger"
              type="button"
              aria-haspopup="dialog"
              data-testid="details-cancel"
              [disabled]="busy()"
              (click)="cancel()"
            >
              {{ 'scheduler.schedule.details.cancel.action' | transloco }}
            </button>
          }
          @if (item.marksArrived) {
            <button
              clgButton
              variant="primary"
              type="button"
              aria-haspopup="dialog"
              data-testid="details-arrive"
              [disabled]="busy()"
              (click)="arrive()"
            >
              {{ 'scheduler.schedule.details.arrive.action' | transloco }}
            </button>
          }
        }
        <button clgButton type="button" data-testid="details-close" (click)="ref.close()">
          {{ 'common.actions.close' | transloco }}
        </button>
      </div>
    </clg-dialog>
  `,
})
export class AppointmentDetailsDialog {
  protected readonly ref =
    inject<DialogRef<AppointmentDetailsResult, AppointmentDetailsDialog>>(DialogRef);
  private readonly data = inject<AppointmentDetailsData>(DIALOG_DATA);
  private readonly api = inject(SchedulerApi);
  private readonly access = inject(ScheduleAccess);
  /** Only on the schedule page; the appointments list has no calendar. */
  private readonly store = inject(ScheduleStore, { optional: true });
  private readonly language = inject(LanguageService);
  private readonly confirm = inject(ClgConfirmService);
  private readonly dialogs = inject(ClgDialogService);
  private readonly injector = inject(Injector);
  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly register = inject(SCHEDULER_COMPLETE_REGISTRATION, { optional: true });

  private readonly details = signal<AppointmentDetails | null>(null);
  private readonly types = signal<readonly AppointmentType[]>([]);
  /** Reading the details, or marking as arrived. */
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);

  /** The details in words, with what the user may do; null until they are read. */
  protected readonly shown = computed(() => {
    const details = this.details();
    if (!details) {
      return null;
    }
    const language = this.language.language();
    const named = (item?: { nameAr: string; nameEn: string }) =>
      item ? localName(item, language) || item.nameAr || item.nameEn : '';
    const doctor = this.data.doctors.find(({ id }) => id === details.doctorId);
    return {
      patientId: details.patientId,
      patient: named({ nameAr: details.patientNameAr, nameEn: details.patientNameEn }),
      patientStatus: details.patientStatus,
      mobileLast3: details.mobileLast3,
      status: details.status,
      walkIn: details.walkIn,
      needsRebooking: details.needsRebooking,
      cancelReason: details.status === 'CANCELLED' ? details.cancelReason : undefined,
      date: dateLabel(details.date, language),
      time: rangeText({ from: details.start, to: details.end }),
      doctor: named(doctor) || '—',
      specialty: named(this.data.specialties.find(({ id }) => id === doctor?.specialtyId)),
      center: named(this.data.centers.find(({ id }) => id === details.centerId)),
      type: named(this.types().find(({ id }) => id === details.typeId)),
      marksArrived: this.access.marksArrived(details),
      cancels: this.access.cancels(details),
      moves: !this.data.noMove && this.access.moves(details),
      completesRegistration: this.register !== null && this.access.completesRegistration(details),
    };
  });

  constructor() {
    this.load();
    // After the details, which matter more; without the types the dialog has no type line.
    this.api
      .appointmentTypes()
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((types) => this.types.set(types));
  }

  /** Reads the details, the first time and after a refused change. What is shown stays meanwhile. */
  protected load(): void {
    this.busy.set(true);
    this.failed.set(false);
    this.api
      .appointment(this.data.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (details) => {
          this.details.set(details);
          this.busy.set(false);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          if (isGone(error)) {
            this.gone();
          } else {
            this.failed.set(true);
          }
        },
      });
  }

  /** Asks first, with the patient and the time: arriving cannot be undone. */
  protected arrive(): void {
    const details = this.details();
    const shown = this.shown();
    if (!details || !shown?.marksArrived || this.busy()) {
      return;
    }
    this.confirm
      .ask({
        titleKey: 'scheduler.schedule.details.arrive.title',
        messageKey: 'scheduler.schedule.details.arrive.message',
        confirmKey: 'scheduler.schedule.details.arrive.action',
        params: { patient: shown.patient, time: shown.time },
        emphasis: shown.patient,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed) {
          this.checkIn(details);
        }
      });
  }

  /**
   * Asks first, with the appointment and for the reason. Cancelled: both dialogs close, and the
   * opener reads the calendar again and moves the focus to the freed slot.
   */
  protected cancel(): void {
    const details = this.details();
    const shown = this.shown();
    if (!details || !shown?.cancels || this.busy()) {
      return;
    }
    openCancelAppointment(this.dialogs, this.injector, {
      id: details.id,
      version: details.version,
      patient: shown.patient,
      doctor: shown.doctor,
      date: shown.date,
      time: shown.time,
    })
      .closed.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (!result) {
          return;
        }
        if (result === 'gone') {
          this.gone();
        } else if ('cancelled' in result) {
          const { doctorId, date, start } = details;
          this.toasts.success('scheduler.schedule.details.cancel.done');
          this.ref.close({ cancelled: { doctorId, date, start } });
        } else {
          // Someone else changed it (409 status-changed, 412): the message, then the appointment
          // as it is, in the dialog and on the calendar.
          this.toasts.error({ messageKey: `errors.${result.refused}` });
          this.load();
          this.reread();
        }
      });
  }

  /** The opener starts move mode with what was read here, version included. */
  protected move(): void {
    const details = this.details();
    if (details && this.shown()?.moves && !this.busy()) {
      this.ref.close({ move: details });
    }
  }

  /** Only the ID goes to the app's patient page; the dialog would cover it. */
  protected completeRegistration(patientId: string): void {
    this.ref.close();
    this.register?.(patientId);
  }

  private checkIn({ id, version }: AppointmentDetails): void {
    this.busy.set(true);
    this.api
      .checkIn(id, version)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (details) => {
          this.details.set(details);
          this.busy.set(false);
          this.toasts.success('scheduler.schedule.details.arrive.done');
          this.reread();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          if (isGone(error)) {
            this.gone();
            return;
          }
          const code = appointmentErrorOf(error);
          if (!code) {
            this.toasts.error({ messageKey: 'scheduler.schedule.details.arrive.failed' });
            return;
          }
          // Someone else changed it (409 status-changed, 412), or the patient is inactive now:
          // the message, then the appointment as it is, in the dialog and on the calendar.
          this.toasts.error({ messageKey: `errors.${code}` });
          this.load();
          this.reread();
        },
      });
  }

  /** The appointment changed, or is not what was shown: the calendar and the opener's list. */
  private reread(): void {
    this.store?.retry();
    this.data.changed?.();
  }

  /**
   * The opener reads the calendar again. Not at once: an answer that is already there comes while
   * the dialog opens, before the opener listens to it.
   */
  private gone(): void {
    this.toasts.error({ messageKey: 'scheduler.schedule.details.gone' });
    void Promise.resolve().then(() => this.ref.close('gone'));
  }
}

function isGone(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404;
}
