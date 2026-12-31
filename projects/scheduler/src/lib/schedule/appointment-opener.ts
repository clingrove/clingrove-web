import { DOCUMENT } from '@angular/common';
import { Injectable, Injector, inject } from '@angular/core';
import { ClgDialogService } from '@clingrove/ui';

import { openAppointmentDetails } from './appointment-details-dialog';
import { ScheduleStore } from './schedule.store';

/** On the button of an appointment in the Day and the Week view: where the focus goes back to. */
export const APPOINTMENT_ID_ATTRIBUTE = 'data-appointment-id';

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
  private readonly document = inject(DOCUMENT);
  private opened = false;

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
    (card ?? this.document.querySelector<HTMLElement>('[data-testid="schedule-grid"]'))?.focus({
      preventScroll: true,
    });
  }
}
