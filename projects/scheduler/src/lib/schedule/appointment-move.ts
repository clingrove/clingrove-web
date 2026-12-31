import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, Injector, computed, inject, signal } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgDialogService, ToastService, localName } from '@clingrove/ui';
import { Subscription } from 'rxjs';

import { dateLabel } from '../configuration/closed-dates';
import { rangeText } from '../configuration/week-hours';
import { busyPeriodsOf, endOfSlots, freeSlotsFrom } from '../data/appointment-slots';
import { slotsOfDay, toMinutes } from '../data/schedule-time';
import { SchedulerApi } from '../data/scheduler-api';
import { APPOINTMENT_ERRORS, STALE_VERSION_CODE } from '../data/scheduler-errors';
import { AppointmentDetails, LocalTime, Rebooking, Schedule } from '../data/scheduler.models';
import { AppointmentOpener } from './appointment-opener';
import { openMoveAppointment } from './move-appointment-dialog';
import { openRebookingDialog } from './rebooking-dialog';
import { RebookingStore } from './rebooking.store';
import { ScheduleAccess } from './schedule-access';
import { AppointmentPlace, ScheduleStore } from './schedule.store';

/** The appointment that is being moved, as it was read. In memory only. */
export interface MovingAppointment {
  details: AppointmentDetails;
  /** Of its doctor: only doctors of this specialty can take it. */
  specialtyId: string;
  /** Started from the needs-rebooking list, which is offered again afterwards. */
  fromList: boolean;
}

/** The schedule as if the appointment were not booked: its own slots count as free. */
export function withoutAppointment(schedule: Schedule, id: string): Schedule {
  return {
    ...schedule,
    days: schedule.days.map((day) =>
      day.appointments?.some((item) => item.id === id)
        ? { ...day, appointments: day.appointments.filter((item) => item.id !== id) }
        : day,
    ),
  };
}

/**
 * Where the appointment can go on the first day of the schedule: per doctor, the starts (minutes
 * of the day) with enough free slots in a row. Only working doctors of the same specialty who are
 * still at the center; the number of slots stays, so the minutes follow the doctor's slot length.
 * The place it has now is left out: that would move nothing.
 */
export function moveStarts(
  schedule: Schedule,
  { details, specialtyId }: Pick<MovingAppointment, 'details' | 'specialtyId'>,
): Map<string, ReadonlySet<number>> {
  const doctors = new Set(
    schedule.doctors
      .filter((doctor) => doctor.active && doctor.specialtyId === specialtyId)
      .map(({ id }) => id),
  );
  const starts = new Map<string, ReadonlySet<number>>();
  for (const day of schedule.days) {
    if (day.date !== schedule.from || day.state !== 'WORKING' || !doctors.has(day.doctorId)) {
      continue;
    }
    const busy = busyPeriodsOf({
      appointments: day.appointments?.filter(({ id }) => id !== details.id),
      busyPeriods: day.busyPeriods,
    });
    const same = day.doctorId === details.doctorId && day.date === details.date;
    starts.set(
      day.doctorId,
      new Set(
        slotsOfDay(day.periods, day.slotMinutes)
          .map((slot) => slot.from)
          .filter(
            (start) =>
              !(same && start === details.start) &&
              freeSlotsFrom(start, day, busy, details.slots) >= details.slots,
          )
          .map(toMinutes),
      ),
    );
  }
  return starts;
}

const GRID = '[data-testid="schedule-grid"]';

/**
 * Moving an appointment to another time or doctor, provided by the page: one appointment at a
 * time, chosen in the details or in the needs-rebooking list, then a free start in the day view,
 * then one move request. What is being moved lives here only: never in the URL or in the browser's
 * storage, and it is gone with the page. An automatic refresh does not touch it.
 */
@Injectable()
export class AppointmentMove {
  private readonly api = inject(SchedulerApi);
  private readonly store = inject(ScheduleStore);
  private readonly access = inject(ScheduleAccess);
  private readonly rebooking = inject(RebookingStore);
  private readonly dialogs = inject(ClgDialogService);
  private readonly injector = inject(Injector);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);
  private readonly document = inject(DOCUMENT);

  private readonly _moving = signal<MovingAppointment | null>(null);
  /**
   * What needed rebooking when an appointment from the list was moved; undefined when the list is
   * not offered. The offer waits for the next reading, which no longer has that appointment.
   */
  private readonly listBefore = signal<Rebooking | null | undefined>(undefined);
  private confirming = false;
  private reading?: Subscription;

  /** null outside move mode. */
  readonly moving = this._moving.asReadonly();

  /** The bar of move mode: whose appointment, and where it is now. */
  readonly shown = computed(() => {
    const moving = this._moving();
    if (!moving) {
      return null;
    }
    const { details } = moving;
    const language = this.language.language();
    return {
      patient: this.named({ nameAr: details.patientNameAr, nameEn: details.patientNameEn }),
      doctor: this.doctorName(details.doctorId),
      date: dateLabel(details.date, language),
      time: rangeText({ from: details.start, to: details.end }),
    };
  });

  /** After a move that started from the list, while it still has appointments. */
  readonly offersList = computed(() => {
    const before = this.listBefore();
    const now = this.rebooking.rebooking();
    return before !== undefined && now !== before && !this._moving() && !!now?.appointments?.length;
  });

  constructor() {
    // Before a dialog or a list closes on the same key: Escape is theirs while one is open.
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        this._moving() &&
        !this.document.querySelector('.cdk-overlay-pane:not(:empty)')
      ) {
        this.stop();
      }
    };
    this.document.addEventListener('keydown', onKey, true);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('keydown', onKey, true);
      this.reading?.unsubscribe();
    });
  }

  /** Enters move mode with details that were just read. */
  start(details: AppointmentDetails, fromList = false): void {
    const doctor = this.store.doctors().find(({ id }) => id === details.doctorId);
    if (!doctor || details.centerId !== this.store.centerId() || !this.access.moves(details)) {
      return;
    }
    this.listBefore.set(undefined);
    this._moving.set({ details, specialtyId: doctor.specialtyId, fromList });
    this.store.beginMove(doctor.specialtyId, details.date);
  }

  /** Leaves move mode and changes nothing; the calendar gets the focus of the bar that goes. */
  stop(): void {
    if (this._moving()) {
      this.end();
      setTimeout(() =>
        this.document.querySelector<HTMLElement>(GRID)?.focus({ preventScroll: true }),
      );
    }
  }

  dismissList(): void {
    this.listBefore.set(undefined);
  }

  /** The needs-rebooking list: an item opens its day, or starts its move. */
  openList(): void {
    const appointments = this.rebooking.rebooking()?.appointments;
    if (!appointments?.length) {
      return;
    }
    this.listBefore.set(undefined);
    openRebookingDialog(this.dialogs, {
      appointments,
      moves: (appointment) => this.access.moves(appointment),
    }).closed.subscribe((result) => {
      if (!result) {
        return;
      }
      if (result.move) {
        this.startFromList(result.appointment);
      } else {
        // Looking at another appointment is not part of a move.
        this.end();
        this.store.openAppointment(result.appointment);
      }
    });
  }

  /** A free start of the shown day was pressed: asks, then sends the one move request. */
  choose(doctorId: string, start: LocalTime): void {
    const moving = this._moving();
    const schedule = this.store.schedule();
    const day = schedule?.days.find(
      (item) => item.doctorId === doctorId && item.date === schedule.from,
    );
    const shown = this.shown();
    if (!moving || !shown || !day || this.confirming) {
      return;
    }
    const { details } = moving;
    this.confirming = true;
    openMoveAppointment(this.dialogs, this.injector, {
      id: details.id,
      version: details.version,
      target: { doctorId, date: day.date, start },
      patient: shown.patient,
      from: { doctor: shown.doctor, date: shown.date, time: shown.time },
      to: {
        doctor: this.doctorName(doctorId),
        date: dateLabel(day.date, this.language.language()),
        time: rangeText({ from: start, to: endOfSlots(start, details.slots, day.slotMinutes) }),
      },
    }).closed.subscribe((result) => {
      this.confirming = false;
      if (!result) {
        return;
      }
      if (result === 'gone') {
        this.toasts.error({ messageKey: 'scheduler.schedule.details.gone' });
        this.end();
        this.store.retry();
      } else if ('moved' in result) {
        this.moved(result.moved, moving.fromList);
      } else if (
        result.refused === APPOINTMENT_ERRORS.statusChanged ||
        result.refused === STALE_VERSION_CODE
      ) {
        // Someone else changed it: the message, then the appointment as it is now.
        this.toasts.error({ messageKey: `errors.${result.refused}` });
        this.end();
        this.store.retry();
        this.injector.get(AppointmentOpener).open(details.id);
      } else {
        // The place is not free after all: the calendar is read again and another can be chosen.
        this.toasts.error({ messageKey: `errors.${result.refused}` });
        this.store.retry();
      }
    });
  }

  /** The list has no version and no length: the details are read first. */
  private startFromList({ id }: AppointmentPlace): void {
    if (this.reading && !this.reading.closed) {
      return;
    }
    this.reading = this.api.appointment(id).subscribe({
      next: (details) => {
        if (this.access.moves(details)) {
          this.start(details, true);
        } else {
          this.toasts.error({ messageKey: `errors.${APPOINTMENT_ERRORS.statusChanged}` });
          this.store.retry();
        }
      },
      error: (error: unknown) => {
        const gone = error instanceof HttpErrorResponse && error.status === 404;
        this.toasts.error({
          messageKey: gone ? 'scheduler.schedule.details.gone' : 'scheduler.schedule.move.failed',
        });
        this.store.retry();
      },
    });
  }

  /** The day of the new place is read again, with the counter, and its card is highlighted. */
  private moved(moved: AppointmentDetails, fromList: boolean): void {
    this.end();
    this.toasts.success('scheduler.schedule.move.done');
    if (fromList) {
      this.listBefore.set(this.rebooking.rebooking());
    }
    this.store.openAppointment(moved);
  }

  private end(): void {
    this._moving.set(null);
    this.store.endMove();
  }

  private doctorName(id: string): string {
    return this.named(this.store.doctors().find((doctor) => doctor.id === id)) || '—';
  }

  private named(item?: { nameAr: string; nameEn: string }): string {
    return item ? localName(item, this.language.language()) || item.nameAr || item.nameEn : '';
  }
}
