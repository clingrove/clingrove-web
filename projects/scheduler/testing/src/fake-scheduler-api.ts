import { HttpErrorResponse } from '@angular/common/http';
import {
  APPOINTMENT_ERRORS,
  Absence,
  AppointmentDetails,
  AppointmentErrorCode,
  AppointmentListQuery,
  AppointmentPage,
  AppointmentSearchRequest,
  AppointmentSearchResult,
  AppointmentStatus,
  AppointmentType,
  BookAppointment,
  CANCEL_REASONS,
  CancelReason,
  CenterConfig,
  ClosedDate,
  DoctorDay,
  DoctorDayState,
  DoctorHours,
  EditAppointment,
  HAS_APPOINTMENTS_CODE,
  LocalDate,
  MAX_APPOINTMENT_SLOTS,
  MoveAppointment,
  NewAppointmentType,
  Period,
  Rebooking,
  RebookingReason,
  Schedule,
  ScheduleAppointment,
  SchedulerApi,
  WeekPeriods,
  appointmentErrorStatus,
  cairoToday,
  datesBetween,
  endOfSlots,
  freeSlotsFrom,
  isValidPeriod,
  overlapOf,
  slotsOfDay,
  weekdayIndex,
} from '@clingrove/scheduler';
import { Observable, defer, map, timer } from 'rxjs';

import {
  FAKE_APPOINTMENT_TYPES,
  FAKE_DOCTORS,
  FAKE_OWN_DOCTOR,
  FAKE_SPECIALTIES,
  FakeAppointment,
  FakeCenter,
  FakePatient,
  FakePatients,
  fakeCenter,
  toLookupPatient,
} from './fake-data';
import { forbidden, invalid, notFound, problem } from './fake-problems';

export interface FakeViewer {
  /** Role names as in the access token: RECEPTIONIST, DOCTOR, ORG_ADMIN. */
  roles: readonly string[];
  /** The doctor this user is; sara when left out. */
  doctorId?: string;
  /**
   * The user's own centers. The appointment search is limited to them (none when left out), and so
   * are a receptionist's absences, rebooking, bookings and appointment list (not checked when left
   * out).
   */
  centerIds?: readonly string[];
}

export interface FakeSchedulerOptions {
  /** Read on every call, so a change of user is seen. */
  viewer: () => FakeViewer;
  delayMs?: number;
  today?: LocalDate;
  /** Share them with a FakePatientLookup; the example patients when left out. */
  patients?: FakePatients;
}

export type FakeFailure =
  | 'network'
  | 'server'
  | 'forbidden'
  | 'stale'
  | 'has-appointments'
  | 'slot-taken'
  | 'patient-overlap'
  | 'status-changed'
  | 'not-bookable'
  | 'patient-inactive';

const FAILURES: Readonly<Record<FakeFailure, () => HttpErrorResponse>> = {
  network: () => new HttpErrorResponse({ status: 0 }),
  server: () => problem(500, 'common.internal'),
  forbidden,
  stale: () => problem(412, 'common.precondition-failed'),
  'has-appointments': () => hasAppointments(3),
  'slot-taken': () => refused(APPOINTMENT_ERRORS.slotTaken),
  'patient-overlap': () => refused(APPOINTMENT_ERRORS.patientOverlap),
  'status-changed': () => refused(APPOINTMENT_ERRORS.statusChanged),
  'not-bookable': () => refused(APPOINTMENT_ERRORS.notBookable),
  'patient-inactive': () => refused(APPOINTMENT_ERRORS.patientInactive),
};

/**
 * scheduling-service in memory: answers after a small delay, keeps changes until the page is
 * reloaded and leaves patient names out by role, as the server will. Errors go straight to the
 * caller: there is no HTTP request, so the error toast interceptor does not see them.
 *
 * Bookings: for a receptionist in their own centers, one patient per slot, 1 to 4 slots in a row
 * inside one working period. The example appointments have the same ids in every center, so an id
 * alone is looked up in the center that was read last, then in the user's and the other read ones.
 */
export class FakeSchedulerApi extends SchedulerApi {
  private readonly today: LocalDate;
  private readonly delayMs: number;
  private readonly centers = new Map<string, FakeCenter>();
  private readonly patients: FakePatients;
  private types: AppointmentType[] = structuredClone([...FAKE_APPOINTMENT_TYPES]);
  private failure: FakeFailure | null = null;
  private lastCenterId: string | null = null;
  private booked = 0;

  constructor(private readonly options: FakeSchedulerOptions) {
    super();
    this.today = options.today ?? cairoToday();
    this.delayMs = options.delayMs ?? 300;
    this.patients = options.patients ?? new FakePatients();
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
      const center = this.center(centerId, true);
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
      const center = this.center(centerId, true);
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
        throw forbidden();
      }
      return centerIds
        .flatMap((centerId) => {
          const center = this.center(centerId);
          return center.appointments
            .filter(
              (item) =>
                item.status !== 'CANCELLED' &&
                item.date >= this.today &&
                matches(this.patientOf(item.patientId), request),
            )
            .map((item) => ({
              ...this.withDoctor(center, centerId, item),
              mobileLast3: this.patientOf(item.patientId).mobile.slice(-3),
            }));
        })
        .sort(byTime);
    });
  }

  override appointmentTypes(): Observable<AppointmentType[]> {
    return this.answer(() => {
      this.access();
      return this.types;
    });
  }

  override addAppointmentType(type: NewAppointmentType): Observable<AppointmentType> {
    return this.answer(() => {
      this.checkOrgAdmin();
      const added = { ...checkedType(type), id: `type-${this.types.length + 1}`, version: 1 };
      this.types = [...this.types, added];
      return added;
    });
  }

  override saveAppointmentType(type: AppointmentType): Observable<AppointmentType> {
    return this.answer(() => {
      this.checkOrgAdmin();
      const current = this.types.find((item) => item.id === type.id);
      if (!current) {
        throw notFound();
      }
      checkVersion(type.version, current.version);
      const saved = { ...checkedType(type), id: current.id, version: current.version + 1 };
      this.types = this.types.map((item) => (item === current ? saved : item));
      return saved;
    });
  }

  override bookAppointment(request: BookAppointment): Observable<AppointmentDetails> {
    return this.answer(() => {
      this.checkDesk(request.centerId);
      const center = this.center(request.centerId, true);
      const patient = this.patientOf(request.patientId);
      const walkIn = request.walkIn === true;
      // A walk-in is here now: today only, and arrived at once, a provisional patient too.
      if (walkIn && request.date !== this.today) {
        throw refused(APPOINTMENT_ERRORS.notBookable);
      }
      const item: FakeAppointment = {
        ...this.placed(center, request, patient),
        id: `b${++this.booked}`,
        patientId: patient.id,
        status: walkIn ? 'ARRIVED' : 'BOOKED',
        walkIn,
        version: 1,
      };
      center.appointments = [...center.appointments, item];
      return this.toDetails(center, request.centerId, item);
    });
  }

  override appointment(id: string): Observable<AppointmentDetails> {
    return this.answer(() => {
      const { center, centerId, item } = this.found(id);
      const { roles, doctorId = FAKE_OWN_DOCTOR, centerIds } = this.options.viewer();
      const desk = roles.includes('RECEPTIONIST') && (!centerIds || centerIds.includes(centerId));
      const own = roles.includes('DOCTOR') && item.doctorId === doctorId;
      if (!desk && !own) {
        throw forbidden();
      }
      return this.toDetails(center, centerId, item);
    });
  }

  override editAppointment(
    id: string,
    version: number,
    changes: EditAppointment,
  ): Observable<AppointmentDetails> {
    return this.change(id, version, (center, item) => ({
      ...item,
      ...this.placed(center, changes, this.patientOf(item.patientId), item),
    }));
  }

  override checkIn(id: string, version: number): Observable<AppointmentDetails> {
    return this.change(id, version, (_, item) => {
      if (this.patientOf(item.patientId).status === 'INACTIVE') {
        throw refused(APPOINTMENT_ERRORS.patientInactive);
      }
      return { ...item, status: 'ARRIVED' };
    });
  }

  override cancelAppointment(
    id: string,
    version: number,
    reason: CancelReason,
  ): Observable<AppointmentDetails> {
    return this.change(id, version, (_, item) => {
      if (!CANCEL_REASONS.includes(reason)) {
        throw invalid('reason');
      }
      return { ...item, status: 'CANCELLED', cancelReason: reason };
    });
  }

  override moveAppointment(
    id: string,
    version: number,
    { doctorId, date, start }: MoveAppointment,
  ): Observable<AppointmentDetails> {
    return this.change(id, version, (center, item) => {
      const target = { doctorId, date, start, typeId: item.typeId, slots: item.slots };
      return { ...item, ...this.placed(center, target, this.patientOf(item.patientId), item) };
    });
  }

  override listAppointments(query: AppointmentListQuery): Observable<AppointmentPage> {
    return this.answer(() => {
      const { roles, doctorId = FAKE_OWN_DOCTOR, centerIds } = this.options.viewer();
      const receptionist = roles.includes('RECEPTIONIST');
      if (!receptionist && !roles.includes('DOCTOR')) {
        throw forbidden();
      }
      const { centerId, from, to, page, size } = query;
      checkRange(from, to);
      if (datesBetween(from, to).length > MAX_LIST_DAYS) {
        throw invalid('to');
      }
      if (!Number.isInteger(page) || page < 0) {
        throw invalid('page');
      }
      if (!Number.isInteger(size) || size < 1 || size > 100) {
        throw invalid('size');
      }
      if (query.patient && Object.keys(query.patient).length !== 1) {
        throw invalid('patient');
      }
      const center = this.center(centerId, true);
      const ownCenter = !receptionist || !centerIds || centerIds.includes(centerId);
      const statuses = query.statuses.length ? query.statuses : ['BOOKED', 'ARRIVED'];
      const found = center.appointments
        .filter(
          (item) =>
            ownCenter &&
            item.date >= from &&
            item.date <= to &&
            (receptionist || item.doctorId === doctorId) &&
            (query.doctorIds.length === 0 || query.doctorIds.includes(item.doctorId)) &&
            statuses.includes(item.status) &&
            (query.needsRebooking === undefined ||
              query.needsRebooking === (this.rebookingReason(center, item) !== null)) &&
            (!query.patient || matches(this.patientOf(item.patientId), query.patient)),
        )
        .sort(byTime);
      return {
        items: found
          .slice(page * size, (page + 1) * size)
          .map((item) => this.toDetails(center, centerId, item)),
        page,
        size,
        totalElements: found.length,
        totalPages: Math.ceil(found.length / size),
      };
    });
  }

  /** A receptionist's change of a BOOKED appointment, with the version that was read. */
  private change(
    id: string,
    version: number,
    work: (center: FakeCenter, item: FakeAppointment) => FakeAppointment,
  ): Observable<AppointmentDetails> {
    return this.answer(() => {
      const { center, centerId, item } = this.found(id);
      this.checkDesk(centerId);
      if (item.status !== 'BOOKED') {
        throw refused(APPOINTMENT_ERRORS.statusChanged);
      }
      checkVersion(version, item.version);
      const changed = { ...work(center, item), version: item.version + 1 };
      center.appointments = center.appointments.map((other) => (other === item ? changed : other));
      return this.toDetails(center, centerId, changed);
    });
  }

  /**
   * Where and how long an appointment would be, or the reason it cannot be there: 422 not
   * bookable, 422 inactive patient, 409 slot taken, 409 the patient is elsewhere, in that order.
   */
  private placed(
    center: FakeCenter,
    target: EditAppointment,
    patient: FakePatient,
    current?: FakeAppointment,
  ): Pick<FakeAppointment, 'doctorId' | 'date' | 'start' | 'end' | 'slots' | 'typeId'> {
    const { doctorId, date, start, typeId, slots } = target;
    if (!Number.isInteger(slots) || slots < 1 || slots > MAX_APPOINTMENT_SLOTS) {
      throw invalid('slots');
    }
    if (!FAKE_DOCTORS.some((doctor) => doctor.id === doctorId)) {
      throw notFound();
    }
    const type = this.types.find((item) => item.id === typeId);
    if (!type) {
      throw notFound();
    }
    const day = orInvalid('date', () => this.workingDay(center, doctorId, date));
    const fits = (busy: Period[]) =>
      orInvalid('start', () => freeSlotsFrom(start, day, busy, slots)) >= slots;
    // An appointment keeps a type that was made inactive after it was booked.
    const typeOffered = type.active || current?.typeId === typeId;
    if (!typeOffered || hasLeft(doctorId) || date < this.today || !fits([])) {
      throw refused(APPOINTMENT_ERRORS.notBookable);
    }
    if (patient.status === 'INACTIVE') {
      throw refused(APPOINTMENT_ERRORS.patientInactive);
    }
    const others = (list: FakeAppointment[]) =>
      list.filter((item) => item !== current && item.status !== 'CANCELLED' && item.date === date);
    const ofDoctor = others(center.appointments).filter((item) => item.doctorId === doctorId);
    if (!fits(ofDoctor.map(timeOf))) {
      throw refused(APPOINTMENT_ERRORS.slotTaken);
    }
    const end = endOfSlots(start, slots, day.slotMinutes);
    const elsewhere = [...this.centers.values()]
      .flatMap((other) => others(other.appointments))
      .some(
        (item) =>
          item.patientId === patient.id && overlapOf(timeOf(item), { from: start, to: end }),
      );
    if (elsewhere) {
      throw refused(APPOINTMENT_ERRORS.patientOverlap);
    }
    return { doctorId, date, start, end, slots, typeId };
  }

  /** The doctor's bookable periods of a date: none when off, absent or the center is closed. */
  private workingDay(center: FakeCenter, doctorId: string, date: LocalDate) {
    const { periods } = plannedDay(center, doctorId, date);
    return {
      date,
      periods: isAbsent(center, doctorId, date) ? [] : periods,
      slotMinutes: hoursOf(center, doctorId).slotMinutes ?? center.config.defaultSlotMinutes,
    };
  }

  private found(id: string): { center: FakeCenter; centerId: string; item: FakeAppointment } {
    const last = this.lastCenterId;
    const own = this.options.viewer().centerIds ?? [];
    const ids = [...new Set([...this.centers.keys(), ...own])].sort(
      (a, b) => Number(b === last) - Number(a === last),
    );
    for (const centerId of ids) {
      const center = this.center(centerId);
      const item = center.appointments.find((appointment) => appointment.id === id);
      if (item) {
        return { center, centerId, item };
      }
    }
    throw notFound();
  }

  private patientOf(id: string): FakePatient {
    const patient = this.patients.find(id);
    if (!patient) {
      throw notFound();
    }
    return patient;
  }

  private toDetails(
    center: FakeCenter,
    centerId: string,
    item: FakeAppointment,
  ): AppointmentDetails {
    const { id, doctorId, date, start, end, slots, typeId, status, walkIn, version } = item;
    const patient = toLookupPatient(this.patientOf(item.patientId));
    return {
      id,
      centerId,
      doctorId,
      date,
      start,
      end,
      slots,
      typeId,
      patientId: patient.id,
      patientNameAr: patient.nameAr,
      patientNameEn: patient.nameEn,
      patientStatus: patient.status,
      mobileLast3: patient.mobileLast3,
      status,
      walkIn,
      needsRebooking: this.rebookingReason(center, item) !== null,
      ...(status === 'CANCELLED' && item.cancelReason ? { cancelReason: item.cancelReason } : {}),
      version,
    };
  }

  /** Bookings and their changes: a receptionist in their own centers. */
  private checkDesk(centerId: string): void {
    const { roles, centerIds } = this.options.viewer();
    if (!roles.includes('RECEPTIONIST') || (centerIds && !centerIds.includes(centerId))) {
      throw forbidden();
    }
  }

  private checkOrgAdmin(): void {
    if (!this.options.viewer().roles.includes('ORG_ADMIN')) {
      throw forbidden();
    }
  }

  /** An org admin in any center, a receptionist in their own. */
  private checkManages(centerId: string): void {
    const { roles, centerIds } = this.options.viewer();
    const own = roles.includes('RECEPTIONIST') && (!centerIds || centerIds.includes(centerId));
    if (!own && !roles.includes('ORG_ADMIN')) {
      throw forbidden();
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

  /** `read`: the user is looking at this center, so an appointment id is looked up there first. */
  private center(centerId: string, read = false): FakeCenter {
    if (read) {
      this.lastCenterId = centerId;
    }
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
      throw forbidden();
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
    // A cancelled appointment gives its slots back and is not on the schedule.
    const booked = center.appointments
      .filter(
        (item) => item.status !== 'CANCELLED' && item.doctorId === doctorId && item.date === date,
      )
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
    const { id, start, end } = item;
    const { nameAr: patientNameAr, nameEn: patientNameEn } = this.patientOf(item.patientId);
    const status = item.status as AppointmentStatus;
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
      (item) =>
        item.status !== 'CANCELLED' && item.doctorId === doctorId && item.date >= this.today,
    ).length;
  }

  /** 409 when an appointment from today on would no longer be inside its doctor's hours. */
  private refuseIfBooked(changed: FakeCenter): void {
    const affected = changed.appointments.filter(
      (item) =>
        item.status !== 'CANCELLED' &&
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

function matches(patient: FakePatient, request: AppointmentSearchRequest): boolean {
  if ('mobile' in request) {
    return patient.mobile.includes(request.mobile);
  }
  return 'nameAr' in request
    ? patient.nameAr.includes(request.nameAr)
    : patient.nameEn.toLowerCase().includes(request.nameEn.toLowerCase());
}

/** The longest range of the appointment list, both dates included. */
const MAX_LIST_DAYS = 31;

function checkedType({ nameAr, nameEn, slots, active }: NewAppointmentType): NewAppointmentType {
  if (typeof nameAr !== 'string' || !nameAr.trim()) {
    throw invalid('nameAr');
  }
  if (typeof nameEn !== 'string' || !nameEn.trim()) {
    throw invalid('nameEn');
  }
  if (!Number.isInteger(slots) || slots < 1 || slots > MAX_APPOINTMENT_SLOTS) {
    throw invalid('slots');
  }
  if (typeof active !== 'boolean') {
    throw invalid('active');
  }
  return { nameAr: nameAr.trim(), nameEn: nameEn.trim(), slots, active };
}

/** A date or time that is not one makes the helpers throw a RangeError: a 400, as on the server. */
function orInvalid<T>(field: string, work: () => T): T {
  try {
    return work();
  } catch (error) {
    throw error instanceof RangeError ? invalid(field) : error;
  }
}

function refused(code: AppointmentErrorCode): HttpErrorResponse {
  return problem(appointmentErrorStatus(code), code);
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

function hasAppointments(affectedCount: number): HttpErrorResponse {
  return problem(409, HAS_APPOINTMENTS_CODE, { affectedCount });
}
