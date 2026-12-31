import { Injectable, Injector, inject, signal } from '@angular/core';
import { ClgDialogService, ToastService } from '@clingrove/ui';

import { SCHEDULER_CLOCK, busyPeriodsOf } from '../data/appointment-slots';
import { SCHEDULER_COMPLETE_REGISTRATION } from '../data/patient-lookup';
import { cairoToday } from '../data/schedule-time';
import { LocalTime } from '../data/scheduler.models';
import { BookingDraft, BookingSlot, openBookingDialog } from './booking-dialog';
import { ScheduleStore } from './schedule.store';
import { WalkInData } from './walk-in';

/** A provisional patient who has just arrived as a walk-in: the ID and the names, in memory only. */
export interface ArrivedProvisional {
  patientId: string;
  nameAr: string;
  nameEn: string;
}

/**
 * Booking from the schedule page, provided by the page: opens the dialog and does what follows it.
 * The dialog belongs to the page, not to a view, so an automatic refresh that redraws the calendar
 * neither closes nor resets it.
 */
@Injectable()
export class Booking {
  private readonly dialogs = inject(ClgDialogService);
  private readonly injector = inject(Injector);
  private readonly store = inject(ScheduleStore);
  private readonly toasts = inject(ToastService);
  private readonly clock = inject(SCHEDULER_CLOCK);
  private readonly register = inject(SCHEDULER_COMPLETE_REGISTRATION, { optional: true });

  private readonly _arrived = signal<ArrivedProvisional | null>(null);
  private readonly _draft = signal<BookingDraft | null>(null);
  private open = false;

  /**
   * The patient and the type of a booking whose time was taken, kept for the next slot that is
   * chosen. In memory only, and gone with the page.
   */
  readonly draft = this._draft.asReadonly();

  /**
   * The provisional patient of the walk-in that was just saved, until the note about them is
   * closed: their registration can be completed from it.
   */
  readonly arrived = this._arrived.asReadonly();
  /** The app has a page to complete a registration on. */
  readonly completesRegistration = this.register !== null;

  forget(): void {
    this._draft.set(null);
  }

  forgetArrived(): void {
    this._arrived.set(null);
  }

  completeRegistration(): void {
    const arrived = this._arrived();
    if (arrived && this.register) {
      this._arrived.set(null);
      this.register(arrived.patientId);
    }
  }

  /**
   * A patient who came without an appointment, from any date or view: the dialog offers the
   * doctors of the shown center with today's next free time. Today is read there unless the page
   * shows it.
   */
  walkIn(): void {
    const centerId = this.store.centerId();
    if (!centerId || this.open) {
      return;
    }
    const today = cairoToday(this.clock());
    const shown = this.store.schedule();
    this._arrived.set(null);
    this.show(null, {
      centerId,
      schedule:
        shown && shown.centerId === centerId && shown.from <= today && today <= shown.to
          ? shown
          : null,
    });
  }

  /** A free slot of the shown day. */
  bookSlot(doctorId: string, start: LocalTime): void {
    const schedule = this.store.schedule();
    const doctor = schedule?.doctors.find(({ id }) => id === doctorId);
    const day = schedule?.days.find(
      (item) => item.doctorId === doctorId && item.date === schedule.from,
    );
    if (!schedule || !doctor || !day || this.open) {
      return;
    }
    const { centerId } = schedule;
    this.show({
      centerId,
      center: this.store.centers()?.find(({ id }) => id === centerId) ?? null,
      doctor,
      specialty: schedule.specialties.find(({ id }) => id === doctor.specialtyId) ?? null,
      date: day.date,
      start,
      periods: day.periods,
      slotMinutes: day.slotMinutes,
      busy: busyPeriodsOf(day),
    });
  }

  private show(slot: BookingSlot | null, walkIn: WalkInData | null = null): void {
    this.open = true;
    openBookingDialog(this.dialogs, this.injector, {
      slot,
      // A walk-in is another patient: the booking that waits for a time stays as it is.
      draft: walkIn ? null : this._draft(),
      walkIn,
    }).closed.subscribe((result) => {
      this.open = false;
      if (!result) {
        return;
      }
      if ('booked' in result) {
        const { booked } = result;
        if (walkIn) {
          this.toasts.success('scheduler.schedule.walkIn.saved');
          if (booked.patientStatus === 'PROVISIONAL') {
            const { patientId, patientNameAr: nameAr, patientNameEn: nameEn } = booked;
            this._arrived.set({ patientId, nameAr, nameEn });
          }
        } else {
          this._draft.set(null);
          this.toasts.success('scheduler.schedule.book.booked');
        }
        // Reads the day again, today's for a walk-in, and the new card gets the focus.
        this.store.openAppointment(booked);
      } else {
        this._draft.set(result.slotTaken);
        this.toasts.error({ messageKey: 'errors.appointment.slot-taken' });
        this.store.retry();
      }
    });
  }
}
