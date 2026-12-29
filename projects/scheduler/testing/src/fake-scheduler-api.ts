import { HttpErrorResponse } from '@angular/common/http';
import {
  Absence,
  AppointmentSearchRequest,
  AppointmentSearchResult,
  CenterConfig,
  ClosedDate,
  DoctorDay,
  DoctorDayState,
  DoctorHours,
  HAS_APPOINTMENTS_CODE,
  LocalDate,
  Period,
  Rebooking,
  RebookingReason,
  Schedule,
  ScheduleAppointment,
  SchedulerApi,
  WeekPeriods,
  cairoToday,
  datesBetween,
  isValidPeriod,
  overlapOf,
  slotsOfDay,
  weekdayIndex,
} from '@clingrove/scheduler';
import { Observable, defer, map, timer } from 'rxjs';

import {
  FAKE_DOCTORS,
  FAKE_OWN_DOCTOR,
  FAKE_SPECIALTIES,
  FakeAppointment,
  FakeCenter,
  fakeCenter,
} from './fake-data';

export interface FakeViewer {
  /** Role names as in the access token: RECEPTIONIST, DOCTOR, ORG_ADMIN. */
  roles: readonly string[];
  /** The doctor this user is; sara when left out. */
  doctorId?: string;
  /**
   * The user's own centers. The appointment search is limited to them (none when left out), and so
   * are a receptionist's absences and rebooking (not checked when left out).
   */
  centerIds?: readonly string[];
}

export interface FakeSchedulerOptions {
  /** Read on every call, so a change of user is seen. */
  viewer: () => FakeViewer;
  delayMs?: number;
  today?: LocalDate;
}

export type FakeFailure = 'network' | 'server' | 'forbidden' | 'stale' | 'has-appointments';

const FAILURES: Readonly<Record<FakeFailure, () => HttpErrorResponse>> = {
  network: () => new HttpErrorResponse({ status: 0 }),
  server: () => problem(500, 'common.internal'),
  forbidden: () => problem(403, 'common.forbidden'),
  stale: () => problem(412, 'common.precondition-failed'),
  'has-appointments': () => hasAppointments(3),
};

/**
 * scheduling-service in memory: answers after a small delay, keeps changes until the page is
 * reloaded and leaves patient names out by role, as the server will. Errors go straight to the
 * caller: there is no HTTP request, so the error toast interceptor does not see them.
 */
export class FakeSchedulerApi extends SchedulerApi {
  private readonly today: LocalDate;
  private readonly delayMs: number;
  private readonly centers = new Map<string, FakeCenter>();
  private failure: FakeFailure | null = null;

  constructor(private readonly options: FakeSchedulerOptions) {
    super();
    this.today = options.today ?? cairoToday();
    this.delayMs = options.delayMs ?? 300;
  }

  /** The next call fails this way, once. */
  failNext(failure: FakeFailure): void {
    this.failure = failure;
  }

  override centerConfig(centerId: string): Observable<CenterConfig> {
    return this.answer(() => this.center(centerId).config);
  }

  override saveCenterConfig(config: CenterConfig): Observable<CenterConfig> {
    return this.answer(() => {
      const center = this.center(config.centerId);
      checkVersion(config.version, center.config.version);
      checkSlot('defaultSlotMinutes', config.defaultSlotMinutes);
      checkDays(config.days);
      const saved = structuredClone({ ...config, version: config.version + 1 });
      this.refuseIfBooked({ ...center, config: saved });
      center.config = saved;
      return saved;
    });
  }

  override closedDates(centerId: string): Observable<ClosedDate[]> {
    return this.answer(() =>
      [...this.center(centerId).closedDates].sort().map((date) => ({ centerId, date })),
    );
  }

  override addClosedDate(centerId: string, date: LocalDate): Observable<ClosedDate> {
    return this.answer(() => {
      const center = this.center(centerId);
      if (!center.closedDates.includes(date)) {
        const closedDates = [...center.closedDates, date];
        this.refuseIfBooked({ ...center, closedDates });
        center.closedDates = closedDates;
      }
      return { centerId, date };
    });
  }

  override removeClosedDate(centerId: string, date: LocalDate): Observable<void> {
    return this.answer(() => {
      const center = this.center(centerId);
      if (!center.closedDates.includes(date)) {
        throw notFound();
      }
      center.closedDates = center.closedDates.filter((closed) => closed !== date);
    });
  }

  override doctorHours(doctorId: string, centerId: string): Observable<DoctorHours> {
    return this.answer(() => hoursOf(this.center(centerId), doctorId));
  }

  override saveDoctorHours(hours: DoctorHours): Observable<DoctorHours> {
    return this.answer(() => {
      const center = this.center(hours.centerId);
      checkVersion(hours.version, hoursOf(center, hours.doctorId).version);
      if (hours.slotMinutes !== null) {
        checkSlot('slotMinutes', hours.slotMinutes);
      }
      checkDays(hours.days);
      const saved = structuredClone({ ...hours, version: hours.version + 1 });
      const all = center.hours.map((item) => (item.doctorId === hours.doctorId ? saved : item));
      this.refuseIfBooked({ ...center, hours: all });
      center.hours = all;
      return saved;
    });
  }

  /** Not refused when appointments are booked: they are then shown as needing rebooking. */
  override addAbsence({ doctorId, centerId, date }: Absence): Observable<Absence> {
    return this.answer(() => {
      this.checkManages(centerId);
      if (!FAKE_DOCTORS.some((doctor) => doctor.id === doctorId && doctor.active)) {
        throw notFound();
      }
      this.checkNotPast(date);
      const center = this.center(centerId);
      if (!isAbsent(center, doctorId, date)) {
        center.absences = [...center.absences, { doctorId, date }];
      }
      return { doctorId, centerId, date };
    });
  }

  override removeAbsence({ doctorId, centerId, date }: Absence): Observable<void> {
    return this.answer(() => {
      this.checkManages(centerId);
      this.checkNotPast(date);
      const center = this.center(centerId);
      if (!isAbsent(center, doctorId, date)) {
        throw notFound();
      }
      center.absences = center.absences.filter(
        (absence) => absence.doctorId !== doctorId || absence.date !== date,
      );
    });
  }

  override rebooking(centerId: string): Observable<Rebooking> {
    return this.answer(() => {
      this.checkManages(centerId);
      const center = this.center(centerId);
      const appointments = center.appointments
        .filter((item) => item.date >= this.today)
        .flatMap((item) => {
          const reason = this.rebookingReason(center, item);
          return reason ? [{ ...this.withDoctor(center, centerId, item), reason }] : [];
        })
        .sort(byTime);
      const names = this.options.viewer().roles.includes('RECEPTIONIST');
      return { count: appointments.length, ...(names ? { appointments } : {}) };
    });
  }

  override schedule(centerId: string, from: LocalDate, to: LocalDate): Observable<Schedule> {
    return this.answer(() => {
      checkRange(from, to);
      const access = this.access();
      const center = this.center(centerId);
      const doctors = FAKE_DOCTORS.filter((doctor) => access.seesDoctor(doctor.id)).map((doctor) =>
        doctor.active ? doctor : { ...doctor, upcomingCount: this.upcomingOf(center, doctor.id) },
      );
      return {
        centerId,
        from,
        to,
        specialties: [...FAKE_SPECIALTIES],
        doctors,
        days: doctors.flatMap((doctor) =>
          datesBetween(from, to).map((date) => this.doctorDay(center, doctor.id, date, access)),
        ),
      };
    });
  }

  override searchAppointments(
    request: AppointmentSearchRequest,
  ): Observable<AppointmentSearchResult[]> {
    return this.answer(() => {
      const { roles, centerIds = [] } = this.options.viewer();
      if (!roles.includes('RECEPTIONIST')) {
        throw problem(403, 'common.forbidden');
      }
      return centerIds
        .flatMap((centerId) => {
          const center = this.center(centerId);
          return center.appointments
            .filter((item) => item.date >= this.today && matches(item, request))
            .map((item) => ({
              ...this.withDoctor(center, centerId, item),
              mobileLast3: item.mobile.slice(-3),
            }));
        })
        .sort(byTime);
    });
  }

  /** An org admin in any center, a receptionist in their own. */
  private checkManages(centerId: string): void {
    const { roles, centerIds } = this.options.viewer();
    const own = roles.includes('RECEPTIONIST') && (!centerIds || centerIds.includes(centerId));
    if (!own && !roles.includes('ORG_ADMIN')) {
      throw problem(403, 'common.forbidden');
    }
  }

  private checkNotPast(date: LocalDate): void {
    if (date < this.today) {
      throw invalid('date');
    }
  }

  /** Runs the work when the delay is over; the caller gets a copy, never the stored objects. */
  private answer<T>(work: () => T): Observable<T> {
    return defer(() => {
      const failure = this.failure;
      this.failure = null;
      return timer(this.delayMs).pipe(
        map(() => {
          if (failure) {
            throw FAILURES[failure]();
          }
          return structuredClone(work());
        }),
      );
    });
  }

  private center(centerId: string): FakeCenter {
    let center = this.centers.get(centerId);
    if (!center) {
      center = fakeCenter(centerId, this.today);
      this.centers.set(centerId, center);
    }
    return center;
  }

  /**
   * RECEPTIONIST: every name. DOCTOR: only their own day. ORG_ADMIN: every doctor, counts only.
   * DOCTOR and ORG_ADMIN: every doctor's counts, names on their own days.
   */
  private access() {
    const { roles, doctorId = FAKE_OWN_DOCTOR } = this.options.viewer();
    const receptionist = roles.includes('RECEPTIONIST');
    const doctor = roles.includes('DOCTOR');
    const orgAdmin = roles.includes('ORG_ADMIN');
    if (!receptionist && !doctor && !orgAdmin) {
      throw problem(403, 'common.forbidden');
    }
    return {
      seesDoctor: (id: string) => receptionist || orgAdmin || id === doctorId,
      seesNames: (id: string) => receptionist || (doctor && id === doctorId),
    };
  }

  private doctorDay(
    center: FakeCenter,
    doctorId: string,
    date: LocalDate,
    access: { seesNames(id: string): boolean },
  ): DoctorDay {
    const hours = plannedDay(center, doctorId, date);
    const planned: PlannedDay =
      hours.state === 'WORKING' && hasLeft(doctorId) && date >= this.today
        ? { state: 'OFF', periods: [] }
        : hours;
    const absent =
      isAbsent(center, doctorId, date) && (planned.state === 'WORKING' || planned.state === 'OFF');
    const { state, periods }: PlannedDay = absent ? { state: 'ABSENT', periods: [] } : planned;
    const slotMinutes = hoursOf(center, doctorId).slotMinutes ?? center.config.defaultSlotMinutes;
    const booked = center.appointments
      .filter((item) => item.doctorId === doctorId && item.date === date)
      .sort((a, b) => a.start.localeCompare(b.start));
    const busy = booked.map(timeOf);
    const free = slotsOfDay(periods, slotMinutes).filter(
      (slot) => !busy.some((period) => overlapOf(slot, period)),
    );
    return {
      doctorId,
      date,
      state,
      periods,
      slotMinutes,
      bookedCount: booked.length,
      freeCount: free.length,
      ...(access.seesNames(doctorId)
        ? { appointments: booked.map((item) => this.toAppointment(center, item)) }
        : { busyPeriods: busy }),
    };
  }

  private toAppointment(center: FakeCenter, item: FakeAppointment): ScheduleAppointment {
    const { id, start, end, patientNameAr, patientNameEn, status } = item;
    const needsRebooking = this.rebookingReason(center, item) !== null;
    return { id, start, end, patientNameAr, patientNameEn, status, needsRebooking };
  }

  private withDoctor(center: FakeCenter, centerId: string, item: FakeAppointment) {
    const doctor = FAKE_DOCTORS.find(({ id }) => id === item.doctorId)!;
    return {
      ...this.toAppointment(center, item),
      centerId,
      doctorId: doctor.id,
      doctorNameAr: doctor.nameAr,
      doctorNameEn: doctor.nameEn,
      date: item.date,
    };
  }

  private rebookingReason(center: FakeCenter, item: FakeAppointment): RebookingReason | null {
    if (item.status !== 'BOOKED') {
      return null;
    }
    if (hasLeft(item.doctorId) && item.date >= this.today) {
      return 'INACTIVE';
    }
    return isAbsent(center, item.doctorId, item.date) ? 'ABSENT' : null;
  }

  private upcomingOf(center: FakeCenter, doctorId: string): number {
    return center.appointments.filter(
      (item) => item.doctorId === doctorId && item.date >= this.today,
    ).length;
  }

  /** 409 when an appointment from today on would no longer be inside its doctor's hours. */
  private refuseIfBooked(changed: FakeCenter): void {
    const affected = changed.appointments.filter(
      (item) =>
        item.date >= this.today &&
        !hasLeft(item.doctorId) &&
        !isAbsent(changed, item.doctorId, item.date) &&
        !plannedDay(changed, item.doctorId, item.date).periods.some((period) => {
          const shared = overlapOf(period, timeOf(item));
          return shared?.from === item.start && shared.to === item.end;
        }),
    ).length;
    if (affected > 0) {
      throw hasAppointments(affected);
    }
  }
}

interface PlannedDay {
  state: DoctorDayState;
  periods: Period[];
}

/** The day by the center's and the doctor's hours, absences aside. */
function plannedDay(center: FakeCenter, doctorId: string, date: LocalDate): PlannedDay {
  const day = weekdayIndex(date);
  const open = center.config.days?.[day];
  if (center.closedDates.includes(date) || open?.length === 0) {
    return { state: 'CENTER_CLOSED', periods: [] };
  }
  const own = hoursOf(center, doctorId).days?.[day];
  if (!open || !own) {
    return { state: 'HOURS_NOT_SET', periods: [] };
  }
  const periods = own.flatMap((period) =>
    open.map((hours) => overlapOf(period, hours)).filter((shared) => shared !== null),
  );
  return { state: periods.length ? 'WORKING' : 'OFF', periods };
}

function isAbsent(center: FakeCenter, doctorId: string, date: LocalDate): boolean {
  return center.absences.some((absence) => absence.doctorId === doctorId && absence.date === date);
}

function hasLeft(doctorId: string): boolean {
  return FAKE_DOCTORS.some((doctor) => doctor.id === doctorId && !doctor.active);
}

function byTime(
  a: { date: LocalDate; start: string },
  b: { date: LocalDate; start: string },
): number {
  return `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`);
}

function hoursOf(center: FakeCenter, doctorId: string): DoctorHours {
  const hours = center.hours.find((item) => item.doctorId === doctorId);
  if (!hours) {
    throw notFound();
  }
  return hours;
}

function matches(item: FakeAppointment, request: AppointmentSearchRequest): boolean {
  if ('mobile' in request) {
    return item.mobile.includes(request.mobile);
  }
  return 'nameAr' in request
    ? item.patientNameAr.includes(request.nameAr)
    : item.patientNameEn.toLowerCase().includes(request.nameEn.toLowerCase());
}

function timeOf(item: FakeAppointment): Period {
  return { from: item.start, to: item.end };
}

function checkVersion(sent: number, current: number): void {
  if (sent !== current) {
    throw FAILURES.stale();
  }
}

function checkSlot(field: string, minutes: number): void {
  if (!Number.isInteger(minutes) || minutes <= 0) {
    throw invalid(field);
  }
}

function checkDays(days: WeekPeriods | null): void {
  const valid =
    days === null ||
    (days.length === 7 &&
      days.every((periods) =>
        periods.every(
          (period, i) =>
            isValidPeriod(period) && !periods.slice(0, i).some((other) => overlapOf(period, other)),
        ),
      ));
  if (!valid) {
    throw invalid('days');
  }
}

function checkRange(from: LocalDate, to: LocalDate): void {
  if (to < from) {
    throw invalid('to');
  }
}

function problem(status: number, code: string, extra: object = {}): HttpErrorResponse {
  return new HttpErrorResponse({
    status,
    error: { status, code, title: `Fake scheduler error: ${code}`, ...extra },
  });
}

function notFound(): HttpErrorResponse {
  return problem(404, 'common.not-found');
}

function invalid(field: string): HttpErrorResponse {
  return problem(400, 'common.validation', { errors: [{ field, code: 'invalid' }] });
}

function hasAppointments(affectedCount: number): HttpErrorResponse {
  return problem(409, HAS_APPOINTMENTS_CODE, { affectedCount });
}
