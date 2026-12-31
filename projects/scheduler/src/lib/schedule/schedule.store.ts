import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, catchError, combineLatest, map, of, switchMap } from 'rxjs';

import { TODAY } from '../configuration/closed-dates';
import { cairoTime, datesBetween } from '../data/schedule-time';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID } from '../data/scheduler-user';
import {
  AppointmentSearchResult,
  LocalDate,
  LocalTime,
  Schedule,
  ScheduleDoctor,
  ScheduleSpecialty,
  WeekPeriods,
} from '../data/scheduler.models';
import { ScheduleAccess } from './schedule-access';
import { GroupBy, SchedulePreferencesStorage, Selection } from './schedule-preferences';
import { DateRange, ScheduleView, rangeOf, stepDate } from './schedule-range';
import { specialtyColorIndex } from './specialty-colors';

/** Columns of the calendar under one heading. */
export type ColumnGroup =
  | { by: 'specialty'; id: string; specialty: ScheduleSpecialty; doctors: ScheduleDoctor[] }
  | { by: 'doctor'; id: string; doctor: ScheduleDoctor; dates: LocalDate[] }
  | { by: 'day'; id: LocalDate; date: LocalDate; doctors: ScheduleDoctor[] };

/** The specialties of a center that have doctors to show, with those doctors. */
interface SpecialtyDoctors {
  specialty: ScheduleSpecialty;
  /** Its color, from specialtyColorIndex. */
  index: number;
  doctors: ScheduleDoctor[];
}

/** Where an appointment is, as the search and the rebooking list give it. */
export type AppointmentPlace = Pick<
  AppointmentSearchResult,
  'id' | 'centerId' | 'doctorId' | 'date'
>;

/** The appointment chosen in a list: IDs only. */
interface FoundAppointment {
  id: string;
  doctorId: string;
  /** Not shown yet: its day is still to be loaded, scrolled to and focused. */
  pending: boolean;
}

interface ScheduleQuery extends DateRange {
  centerId: string;
}

/** The center's weekly hours, as far as they are known. */
interface CenterHours {
  /** null: not set, or not readable. */
  days: WeekPeriods | null;
  readable: boolean;
}

/** How often the visible range is read again. */
export const REFRESH_MS = 30_000;

const sameQuery = (a: ScheduleQuery | null, b: ScheduleQuery | null) =>
  a?.centerId === b?.centerId && a?.from === b?.from && a?.to === b?.to;

/**
 * State of the schedule page, provided by the page. The choices are remembered per user; names and
 * appointments stay in memory only and are gone when the page closes.
 */
@Injectable()
export class ScheduleStore {
  private readonly api = inject(SchedulerApi);
  private readonly centersSource = inject(SCHEDULER_CENTERS);
  private readonly userId = inject(SCHEDULER_USER_ID);
  private readonly access = inject(ScheduleAccess);
  private readonly storage = inject(SchedulePreferencesStorage);
  private readonly today = inject(TODAY);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  private readonly saved = this.storage.read(this.userId());
  private readonly _centers = signal<readonly SchedulerCenter[] | null>(null);
  private readonly _centersFailed = signal(false);
  private readonly _centerId = signal('');
  private readonly _date = signal(this.today());
  private readonly _view = signal(this.saved.view);
  private readonly _groupBy = signal(this.saved.groupBy);
  private readonly specialtyChoice = signal<Selection>(this.saved.specialtyIds);
  private readonly doctorChoice = signal<Selection>(this.saved.doctorIds);
  /** The last answer for the chosen center; its dates may be of an earlier range. */
  private readonly loaded = signal<Schedule | null>(null);
  private readonly centerHours = signal<CenterHours | null>(null);
  private readonly _loading = signal(false);
  private readonly _failed = signal(false);
  private readonly attempt = signal(0);
  private readonly found = signal<FoundAppointment | null>(null);
  private readonly _dayOpened = signal(false);
  /** The specialty of the appointment that is being moved. In memory only, never saved. */
  private readonly _movingSpecialtyId = signal<string | null>(null);

  private readonly tabVisible = signal(this.document.visibilityState !== 'hidden');
  /** The server no longer accepts the session (401), until a reading works again. */
  private readonly rejected = signal(false);
  private readonly inSession = computed(() => this.userId() !== null && !this.rejected());
  private refreshing?: Subscription;
  private readonly _refreshes = signal(0);
  private readonly refreshFailed = signal(false);
  private readonly readAt = signal<LocalTime>('');

  /** null until they are read. */
  readonly centers = this._centers.asReadonly();
  readonly centersFailed = this._centersFailed.asReadonly();
  /** Empty until a center is chosen. */
  readonly centerId = this._centerId.asReadonly();
  readonly date = this._date.asReadonly();
  /** Moving an appointment is done in the day view; the saved view comes back afterwards. */
  readonly view = computed<ScheduleView>(() => (this.moving() ? 'day' : this._view()));
  /** An appointment is being moved: the center, the view and both lists are fixed meanwhile. */
  readonly moving = computed(() => this._movingSpecialtyId() !== null);
  /** Every doctor of the chosen center, also one the lists hide; empty until it is read. */
  readonly doctors = computed<readonly ScheduleDoctor[]>(() => this.loaded()?.doctors ?? []);
  /** A choice saved with another role does not count while its control is hidden. */
  readonly groupBy = computed<GroupBy>(() =>
    this.access.choosesDoctors() ? this._groupBy() : 'doctor',
  );
  /** The center's weekly hours, read with the first week; null when not set or not readable. */
  readonly centerDays = computed(() => this.centerHours()?.days ?? null);
  /** The center's hours were read and are not set: there is no calendar to show yet. */
  readonly centerWithoutHours = computed(() => {
    const hours = this.centerHours();
    return hours !== null && hours.readable && hours.days === null;
  });
  readonly loading = this._loading.asReadonly();
  readonly failed = this._failed.asReadonly();
  /** Changes with every new reading of the same dates, after a change or a failure. */
  readonly readings = this.attempt.asReadonly();
  /** Changes with every automatic refresh that worked. */
  readonly refreshes = this._refreshes.asReadonly();
  /** Set by the RebookingStore while it reads: a refresh is one request at a time. */
  readonly readingRebooking = signal(false);
  /** When the shown data was read, HH:mm in Cairo; null unless the last refresh failed. */
  readonly staleSince = computed(() =>
    this.refreshFailed() && this.schedule() ? this.readAt() : null,
  );

  /** A day was opened from the week or the month, whose pressed cell is gone: focus the day. */
  readonly dayOpened = this._dayOpened.asReadonly();

  /** The appointment to highlight in the day view. */
  readonly foundId = computed(() => this.found()?.id ?? null);
  /** The same, once its day is loaded and until the day view has moved to it. */
  readonly arrivingId = computed(() => {
    const found = this.found();
    return found?.pending && !this._loading() && !this._failed() ? found.id : null;
  });

  readonly range = computed(() => rangeOf(this.view(), this._date()));
  private readonly query = computed<ScheduleQuery | null>(
    () => (this._centerId() ? { centerId: this._centerId(), ...this.range() } : null),
    { equal: sameQuery },
  );

  /** The data of the visible range; null while it is not there. */
  readonly schedule = computed(() => {
    const loaded = this.loaded();
    return sameQuery(loaded, this.query()) ? loaded : null;
  });

  /** The options of the specialty list; null until the center's data is there. */
  readonly specialties = computed<readonly SpecialtyDoctors[] | null>(() => {
    const loaded = this.loaded();
    return (
      loaded &&
      loaded.specialties
        .map((specialty) => ({
          specialty,
          index: specialtyColorIndex(specialty),
          doctors: loaded.doctors.filter(
            (doctor) => isShown(doctor) && doctor.specialtyId === specialty.id,
          ),
        }))
        .filter(({ doctors }) => doctors.length > 0)
    );
  });
  /** What the user chose, whatever a move adds to it. */
  private readonly chosenSpecialtyIds = computed(() =>
    existing(
      this.access.choosesDoctors() ? this.specialtyChoice() : null,
      (this.specialties() ?? []).map(({ specialty }) => specialty.id),
    ),
  );
  private readonly chosenDoctorIds = computed(() => {
    const chosen = new Set(this.chosenSpecialtyIds());
    return existing(
      this.access.choosesDoctors() ? this.doctorChoice() : null,
      doctorIdsOf((this.specialties() ?? []).filter(({ specialty }) => chosen.has(specialty.id))),
    );
  });
  /** The specialty of a move is shown with all its doctors; the user's choice is not changed. */
  private readonly movingSpecialty = computed(() => {
    const id = this._movingSpecialtyId();
    return (this.specialties() ?? []).find(({ specialty }) => specialty.id === id) ?? null;
  });
  readonly selectedSpecialtyIds = computed(() => {
    const chosen = this.chosenSpecialtyIds();
    const moving = this.movingSpecialty()?.specialty.id;
    return moving && !chosen.includes(moving) ? [...chosen, moving] : chosen;
  });

  /** The options of the doctor list: the doctors of the selected specialties. */
  readonly listedDoctors = computed<readonly SpecialtyDoctors[]>(() => {
    const selected = new Set(this.selectedSpecialtyIds());
    return (this.specialties() ?? []).filter(({ specialty }) => selected.has(specialty.id));
  });
  readonly selectedDoctorIds = computed(() => {
    const chosen = this.chosenDoctorIds();
    const moving = this.movingSpecialty();
    return moving ? [...new Set([...chosen, ...doctorIdsOf([moving])])] : chosen;
  });

  private readonly visible = computed(() => {
    const selected = new Set(this.selectedDoctorIds());
    return this.listedDoctors()
      .map(({ specialty, doctors }) => ({
        specialty,
        doctors: doctors.filter((doctor) => selected.has(doctor.id)),
      }))
      .filter(({ doctors }) => doctors.length > 0);
  });
  /** The selected doctors, by specialty. */
  readonly visibleDoctors = computed(() => this.visible().flatMap(({ doctors }) => doctors));

  readonly columnGroups = computed<ColumnGroup[]>(() => {
    const doctors = this.visibleDoctors();
    const { from, to } = this.range();
    if (doctors.length === 0) {
      return [];
    }
    switch (this.groupBy()) {
      case 'specialty':
        return this.visible().map((group) => ({
          by: 'specialty',
          id: group.specialty.id,
          ...group,
        }));
      case 'doctor':
        return doctors.map((doctor) => ({
          by: 'doctor',
          id: doctor.id,
          doctor,
          dates: datesBetween(from, to),
        }));
      case 'day':
        return datesBetween(from, to).map((date) => ({ by: 'day', id: date, date, doctors }));
    }
  });

  constructor() {
    this.loadCenters();
    // The cleanup cancels the request when the center or the range changes and when the page closes.
    effect((onCleanup) => {
      const query = this.query();
      this.attempt();
      if (query) {
        const request = untracked(() => this.load(query));
        onCleanup(() => request.unsubscribe());
      }
    });
    this.refreshWhileVisible();
  }

  loadCenters(): void {
    this._centersFailed.set(false);
    this.centersSource.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (centers) => {
        this._centers.set(centers);
        if (centers.some((center) => center.id === this.saved.centerId)) {
          this._centerId.set(this.saved.centerId);
        } else {
          // The saved lists belong to a center that is gone.
          this.showCenter(centers.length === 1 ? centers[0].id : '');
        }
      },
      error: () => this._centersFailed.set(true),
    });
  }

  /** Another center has other doctors: both lists go back to all. */
  setCenter(centerId: string): void {
    if (centerId && centerId !== this._centerId() && !this.moving()) {
      this.showCenter(centerId);
      this.remember();
    }
  }

  setView(view: ScheduleView): void {
    if (this.moving()) {
      return;
    }
    this._view.set(view);
    this.remember();
  }

  /**
   * Move mode: the day of the appointment, with every doctor of its specialty. The view and the
   * lists the user chose are kept and not saved again, so endMove() brings them back.
   */
  beginMove(specialtyId: string, date: LocalDate): void {
    this.found.set(null);
    this._dayOpened.set(false);
    this._movingSpecialtyId.set(specialtyId);
    this._date.set(date);
  }

  endMove(): void {
    this._movingSpecialtyId.set(null);
  }

  setGroupBy(groupBy: GroupBy): void {
    this._groupBy.set(groupBy);
    this.remember();
  }

  /** The doctors of a specialty go with it, and are all selected when it comes back. */
  setSpecialties(ids: readonly string[]): void {
    if (this.moving()) {
      return;
    }
    const before = new Set(this.selectedSpecialtyIds());
    const doctors = new Set(this.selectedDoctorIds());
    const all = this.specialties() ?? [];
    const added = all.filter(
      ({ specialty }) => ids.includes(specialty.id) && !before.has(specialty.id),
    );
    doctorIdsOf(added).forEach((id) => doctors.add(id));
    this.specialtyChoice.set(
      toSelection(
        ids,
        all.map(({ specialty }) => specialty.id),
      ),
    );
    this.setDoctors([...doctors]);
  }

  setDoctors(ids: readonly string[]): void {
    if (this.moving()) {
      return;
    }
    this.doctorChoice.set(toSelection(ids, doctorIdsOf(this.listedDoctors())));
    this.remember();
  }

  /** One day, week or month forward (1) or back (-1). */
  move(step: 1 | -1): void {
    this.found.set(null);
    this._date.update((date) => stepDate(this.view(), date, step));
  }

  goToToday(): void {
    this.found.set(null);
    this._date.set(this.today());
  }

  /** The day, week or month that holds a date; the view stays. */
  goToDate(date: LocalDate): void {
    this.found.set(null);
    this._date.set(date);
  }

  /** The day view of a date; the center, the grouping and both lists stay. */
  openDay(date: LocalDate): void {
    this.found.set(null);
    this._date.set(date);
    this.setView('day');
    this._dayOpened.set(true);
  }

  /** The day view has taken the focus. */
  dayFocused(): void {
    this._dayOpened.set(false);
  }

  /** The day view at an appointment from a list, which may be in another center. */
  openAppointment({ id, centerId, doctorId, date }: AppointmentPlace): void {
    if (centerId !== this._centerId()) {
      this.showCenter(centerId);
    }
    this.openDay(date);
    // The appointment gets the focus, not the day.
    this._dayOpened.set(false);
    this.found.set({ id, doctorId, pending: true });
    // Read again even when the day is there: the appointment may be newer than it.
    this._loading.set(true);
    this.retry();
  }

  /** The day view has moved to the appointment; it stays highlighted. */
  arrived(): void {
    this.found.update((found) => found && { ...found, pending: false });
  }

  /** Reads the visible range again. */
  retry(): void {
    this.attempt.update((attempt) => attempt + 1);
  }

  /** Adds the doctor, and only them, to what the lists show. */
  private reveal(doctorId: string): void {
    const doctors = this.selectedDoctorIds();
    const all = this.specialties() ?? [];
    const own = all.find((item) => item.doctors.some((doctor) => doctor.id === doctorId));
    if (!own || doctors.includes(doctorId)) {
      return;
    }
    this.specialtyChoice.set(
      toSelection(
        [...this.selectedSpecialtyIds(), own.specialty.id],
        all.map(({ specialty }) => specialty.id),
      ),
    );
    this.setDoctors([...doctors, doctorId]);
  }

  /** Shows the doctor of a chosen appointment, or drops it when it is no longer on that day. */
  private settleFound(schedule: Schedule): void {
    const found = this.found();
    if (!found?.pending) {
      return;
    }
    this.reveal(found.doctorId);
    const there = schedule.days.some(
      (day) =>
        day.doctorId === found.doctorId && day.appointments?.some((item) => item.id === found.id),
    );
    if (!there || !this.selectedDoctorIds().includes(found.doctorId)) {
      this.found.set(null);
    }
  }

  private showCenter(centerId: string): void {
    this.found.set(null);
    this._centerId.set(centerId);
    this.specialtyChoice.set(null);
    this.doctorChoice.set(null);
    this.loaded.set(null);
    this.centerHours.set(null);
  }

  private load(query: ScheduleQuery): Subscription {
    const { centerId, from, to } = query;
    // One request at a time: this one is newer.
    this.refreshing?.unsubscribe();
    this._loading.set(true);
    this._failed.set(false);
    const known = this.centerHours();
    const schedule = this.api.schedule(centerId, from, to);
    // The week view needs the weekly hours. Together, so a row does not disappear after the week is
    // shown. Without them it shows all seven days.
    const reading: Observable<[Schedule, CenterHours | null]> =
      this.view() === 'week' && !known?.days
        ? combineLatest([schedule, this.readHours(centerId)])
        : this.withHours(schedule, centerId, !known?.days);
    return reading.subscribe({
      next: ([schedule, hours]) => {
        this.show(query, schedule, hours);
        this.settleFound(schedule);
        this._loading.set(false);
      },
      error: () => {
        this._loading.set(false);
        this._failed.set(true);
      },
    });
  }

  private show(query: ScheduleQuery, schedule: Schedule, hours: CenterHours | null): void {
    this.centerHours.set(hours);
    this.loaded.set({ ...schedule, ...query });
    this.readAt.set(cairoTime());
    this.refreshFailed.set(false);
    this.rejected.set(false);
  }

  /** The schedule, then the center's hours if `read` and the schedule looks as if there are none. */
  private withHours(
    schedule: Observable<Schedule>,
    centerId: string,
    read: boolean,
  ): Observable<[Schedule, CenterHours | null]> {
    return schedule.pipe(
      switchMap((answer) =>
        (read && mayLackHours(answer) ? this.readHours(centerId) : of(this.centerHours())).pipe(
          map((hours): [Schedule, CenterHours | null] => [answer, hours]),
        ),
      ),
    );
  }

  private readHours(centerId: string): Observable<CenterHours> {
    return this.api.centerConfig(centerId).pipe(
      map(({ days }) => ({ days, readable: true })),
      catchError(() => of({ days: null, readable: false })),
    );
  }

  /** Every 30 seconds in a visible tab, and at once when the user comes back to it. */
  private refreshWhileVisible(): void {
    const onVisibility = () => {
      this.tabVisible.set(this.document.visibilityState !== 'hidden');
      this.refresh();
    };
    this.document.addEventListener('visibilitychange', onVisibility);
    this.destroyRef.onDestroy(() => {
      this.document.removeEventListener('visibilitychange', onVisibility);
      this.refreshing?.unsubscribe();
    });
    effect((onCleanup) => {
      if (!this.inSession()) {
        this.refreshing?.unsubscribe();
      } else if (this.tabVisible()) {
        const timer = setInterval(() => this.refresh(), REFRESH_MS);
        onCleanup(() => clearInterval(timer));
      }
    });
  }

  /**
   * Reads the visible range again without a sign of loading. The data stays when it fails. Skipped
   * while anything is being read, and when there is nothing to refresh.
   */
  private refresh(): void {
    const query = this.query();
    const running =
      this._loading() || this.readingRebooking() || (this.refreshing && !this.refreshing.closed);
    if (
      !query ||
      running ||
      !this.tabVisible() ||
      !this.inSession() ||
      this._failed() ||
      !this.schedule()
    ) {
      return;
    }
    const { centerId, from, to } = query;
    const known = this.centerHours();
    // Hours that could not be read are not asked for again: each failure would show a toast.
    const read = !known?.days && known?.readable !== false;
    this.refreshing = this.withHours(
      this.api.schedule(centerId, from, to, { refresh: true }),
      centerId,
      read,
    ).subscribe({
      next: ([schedule, hours]) => {
        // The user has just moved on; that reading is about to start.
        if (sameQuery(query, this.query())) {
          this.show(query, schedule, hours);
          this._refreshes.update((count) => count + 1);
        }
      },
      error: (error: unknown) => {
        this.refreshFailed.set(true);
        this.rejected.set(error instanceof HttpErrorResponse && error.status === 401);
      },
    });
  }

  private remember(): void {
    this.storage.write(this.userId(), {
      centerId: this._centerId(),
      view: this._view(),
      groupBy: this._groupBy(),
      specialtyIds: this.specialtyChoice(),
      doctorIds: this.doctorChoice(),
    });
  }
}

/** Hours are missing and nobody has any: the doctors' own, or the center's. */
function mayLackHours({ days }: Schedule): boolean {
  return (
    days.some(({ state }) => state === 'HOURS_NOT_SET') &&
    !days.some(({ state }) => state === 'WORKING' || state === 'OFF')
  );
}

/** A doctor who left the center stays while there are appointments to rebook. */
function isShown({ active, upcomingCount = 0 }: ScheduleDoctor): boolean {
  return active || upcomingCount > 0;
}

function doctorIdsOf(specialties: readonly SpecialtyDoctors[]): string[] {
  return specialties.flatMap(({ doctors }) => doctors.map((doctor) => doctor.id));
}

/** The chosen IDs that exist. When none of them does any more, the choice is void: all of them. */
function existing(choice: Selection, ids: readonly string[]): readonly string[] {
  if (choice === null) {
    return ids;
  }
  const found = ids.filter((id) => choice.includes(id));
  return found.length === 0 && choice.length > 0 ? ids : found;
}

/** null when all are chosen, so that a doctor or specialty added later is shown too. */
function toSelection(chosen: readonly string[], ids: readonly string[]): Selection {
  const found = ids.filter((id) => chosen.includes(id));
  return found.length === ids.length ? null : found;
}
