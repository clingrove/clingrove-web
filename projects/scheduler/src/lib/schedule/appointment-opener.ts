import { DOCUMENT } from '@angular/common';
import { Injectable, Injector, effect, inject, signal, untracked } from '@angular/core';
import { ClgDialogService } from '@clingrove/ui';

import { FreedSlot, openAppointmentDetails } from './appointment-details-dialog';
import { AppointmentMove } from './appointment-move';
import { ScheduleStore } from './schedule.store';

/** On the button of an appointment in the Day and the Week view: where the focus goes back to. */
export const APPOINTMENT_ID_ATTRIBUTE = 'data-appointment-id';
/** On the button of a free slot in the Day view, its start: where the focus goes after a cancel. */
export const SLOT_START_ATTRIBUTE = 'data-slot-start';
const GRID = '[data-testid="schedule-grid"]';

/**
 * The details of an appointment, opened from a card of the Day view or an appointment of the Week
 * view. Provided by the page, like Booking: the dialog belongs to the page, not to a view, so an
 * automatic refresh that redraws the calendar neither closes nor resets it.
 */
@Injectable()
export class AppointmentOpener {
  private readonly dialogs = inject(ClgDialogService);
  private readonly injector = inject(Injector);
  private readonly store = inject(ScheduleStore);
  private readonly move = inject(AppointmentMove);
  private readonly document = inject(DOCUMENT);
  private opened = false;
  /** A cancelled appointment's place, until the calendar without it is on the page. */
  private readonly freed = signal<(FreedSlot & { before: unknown }) | null>(null);

  constructor() {
    effect(() => {
      const freed = this.freed();
      if (!freed) {
        return;
      }
      const schedule = this.store.schedule();
      if (this.store.failed()) {
        untracked(() => this.freed.set(null));
      } else if (schedule && schedule !== freed.before && !this.store.loading()) {
        untracked(() => this.freed.set(null));
        // After the views have drawn the new reading.
        setTimeout(() => this.focusSlot(freed));
      }
    });
  }

  open(id: string): void {
    const schedule = this.store.schedule();
    if (!schedule || this.opened) {
      return;
    }
    this.opened = true;
    openAppointmentDetails(this.dialogs, this.injector, {
      id,
      centers: this.store.centers() ?? [],
      doctors: schedule.doctors,
      specialties: schedule.specialties,
    }).closed.subscribe((result) => {
      this.opened = false;
      if (result === 'gone') {
        // The appointment is no longer there: the calendar still shows it.
        this.store.retry();
      } else if (result && 'move' in result) {
        // Move mode: its bar takes the focus, and the card is no button meanwhile.
        this.move.start(result.move);
        return;
      } else if (result) {
        // Cancelled: its card goes with the next reading, which the needs-rebooking counter
        // follows. The calendar holds the focus until the freed slot is there.
        this.freed.set({ ...result.cancelled, before: schedule });
        this.store.retry();
        this.grid()?.focus({ preventScroll: true });
        return;
      }
      this.focusCard(id);
    });
  }

  /**
   * Back to the card that was pressed. The calendar may have been read again meanwhile, so the
   * card is looked up by its appointment; when it is gone, the calendar takes the focus.
   */
  private focusCard(id: string): void {
    const cards = this.document.querySelectorAll<HTMLElement>(`[${APPOINTMENT_ID_ATTRIBUTE}]`);
    const card = [...cards].find((item) => item.getAttribute(APPOINTMENT_ID_ATTRIBUTE) === id);
    (card ?? this.grid())?.focus({ preventScroll: true });
  }

  /**
   * To the first slot the cancelled appointment held, when the Day view shows it as a slot to
   * book. Not when the user has moved on meanwhile; otherwise the calendar keeps the focus.
   */
  private focusSlot({ doctorId, date, start }: FreedSlot): void {
    const grid = this.grid();
    const active = this.document.activeElement;
    if (!grid || (active !== grid && active !== this.document.body)) {
      return;
    }
    const column =
      this.store.view() === 'day' && this.store.date() === date
        ? [...grid.querySelectorAll<HTMLElement>('[data-testid="day-column"]')].find(
            (item) => item.getAttribute('data-id') === doctorId,
          )
        : undefined;
    const slot = [
      ...(column?.querySelectorAll<HTMLElement>(`[${SLOT_START_ATTRIBUTE}]`) ?? []),
    ].find((item) => item.getAttribute(SLOT_START_ATTRIBUTE) === start);
    (slot ?? grid).focus({ preventScroll: true });
  }

  private grid(): HTMLElement | null {
    return this.document.querySelector<HTMLElement>(GRID);
  }
}
