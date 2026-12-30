import { Injectable, Injector, inject, signal } from '@angular/core';
import { ClgDialogService, ToastService } from '@clingrove/ui';

import { busyPeriodsOf } from '../data/appointment-slots';
import { LocalTime } from '../data/scheduler.models';
import { BookingDraft, BookingSlot, openBookingDialog } from './booking-dialog';
import { ScheduleStore } from './schedule.store';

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

  private readonly _draft = signal<BookingDraft | null>(null);
  private open = false;

  /**
   * The patient and the type of a booking whose time was taken, kept for the next slot that is
   * chosen. In memory only, and gone with the page.
   */
  readonly draft = this._draft.asReadonly();

  forget(): void {
    this._draft.set(null);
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

  private show(slot: BookingSlot | null): void {
    this.open = true;
    openBookingDialog(this.dialogs, this.injector, { slot, draft: this._draft() }).closed.subscribe(
      (result) => {
        this.open = false;
        if (!result) {
          return;
        }
        if ('booked' in result) {
          this._draft.set(null);
          this.toasts.success('scheduler.schedule.book.booked');
          // Reads the day again, and the new card gets the focus.
          this.store.openAppointment(result.booked);
        } else {
          this._draft.set(result.slotTaken);
          this.toasts.error({ messageKey: 'errors.appointment.slot-taken' });
          this.store.retry();
        }
      },
    );
  }
}
