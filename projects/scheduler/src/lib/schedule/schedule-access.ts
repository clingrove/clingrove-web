import { Injectable, computed, inject } from '@angular/core';

import { TODAY } from '../configuration/closed-dates';
import { SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { LocalDate } from '../data/scheduler.models';

/**
 * What the signed-in user's roles change on the schedule page, provided by the page. The only place
 * that reads the roles: the toolbar asks it, and the three views get its result through the
 * ScheduleStore. Patient names are not decided here: the server leaves them out of its answer.
 */
@Injectable()
export class ScheduleAccess {
  private readonly roles = inject(SCHEDULER_USER_ROLES);
  private readonly today = inject(TODAY);

  /**
   * Group by and the two list boxes, for whoever sees every doctor of a center. A doctor without
   * another role has only their own column, so there is nothing to choose or to group.
   */
  readonly choosesDoctors = computed(() =>
    this.roles().some((role) => role === 'RECEPTIONIST' || role === 'ORG_ADMIN'),
  );

  /** Marking a doctor absent, and seeing what has to be rebooked in the center. */
  readonly managesAbsences = this.choosesDoctors;

  /** Searching patients' appointments is for the desk only; the server refuses anyone else. */
  readonly findsAppointments = computed(() => this.roles().includes('RECEPTIONIST'));

  /** Booking is the desk's work, like the search. */
  readonly addsAppointments = this.findsAppointments;

  /**
   * A walk-in is the desk's work too, on any date or view: it is always for today. The centers on
   * the page are the receptionist's own, and the server refuses any other.
   */
  readonly addsWalkIns = this.findsAppointments;

  /**
   * The desk books a free slot until it ends: one that has begun is still for a patient who has
   * just arrived. The centers on the page are the receptionist's own, and the server refuses any
   * other. `end` and `now` are minutes of the day in Cairo.
   */
  booksSlot(date: LocalDate, end: number, now: number): boolean {
    const today = this.today();
    return this.addsAppointments() && (date > today || (date === today && end > now));
  }

  /** Only an org admin may open the configuration page, so only they get a link to it. */
  readonly configures = computed(() => this.roles().includes('ORG_ADMIN'));

  /** A doctor picks a center only when there is more than one. */
  picksCenter(centers: number): boolean {
    return this.choosesDoctors() || centers > 1;
  }
}
