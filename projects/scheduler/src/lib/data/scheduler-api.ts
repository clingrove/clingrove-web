import { Observable } from 'rxjs';

import {
  Absence,
  AppointmentDetails,
  AppointmentListQuery,
  AppointmentPage,
  AppointmentSearchRequest,
  AppointmentSearchResult,
  AppointmentType,
  BookAppointment,
  CancelReason,
  CenterConfig,
  ClosedDate,
  DoctorHours,
  EditAppointment,
  LocalDate,
  MoveAppointment,
  NewAppointmentType,
  Rebooking,
  Schedule,
} from './scheduler.models';

export interface ReadOptions {
  /**
   * An automatic refresh, not a user's request: sent as `refresh=true`, so the server can leave it
   * out of the "schedule opened" audit. Its failure shows no toast.
   */
  refresh?: boolean;
}

/**
 * The scheduling-service API (draft contract). The app provides HttpSchedulerApi, or the
 * in-memory fake of @clingrove/scheduler/testing in local development.
 *
 * Failures are HttpErrorResponse with Problem Details: 412 when the version is stale, 409
 * `schedule.has-appointments` when booked appointments block a change (see affectedCountOf), and
 * the appointment codes of scheduler-errors.ts (see appointmentErrorOf).
 */
export abstract class SchedulerApi {
  abstract centerConfig(centerId: string): Observable<CenterConfig>;
  /** Pass the version that was read; the answer has the new one. */
  abstract saveCenterConfig(config: CenterConfig): Observable<CenterConfig>;

  abstract closedDates(centerId: string): Observable<ClosedDate[]>;
  abstract addClosedDate(centerId: string, date: LocalDate): Observable<ClosedDate>;
  abstract removeClosedDate(centerId: string, date: LocalDate): Observable<void>;

  abstract doctorHours(doctorId: string, centerId: string): Observable<DoctorHours>;
  /** Pass the version that was read; the answer has the new one. */
  abstract saveDoctorHours(hours: DoctorHours): Observable<DoctorHours>;

  /**
   * For an org admin (any center) and a receptionist (own centers), today or later. Never refused
   * because of appointments: they are marked as needing rebooking.
   */
  abstract addAbsence(absence: Absence): Observable<Absence>;
  abstract removeAbsence(absence: Absence): Observable<void>;

  /** For the same users: what needs rebooking in a center from today on. */
  abstract rebooking(centerId: string, options?: ReadOptions): Observable<Rebooking>;

  /** Both dates included. What each day holds depends on the user's roles (see DoctorDay). */
  abstract schedule(
    centerId: string,
    from: LocalDate,
    to: LocalDate,
    options?: ReadOptions,
  ): Observable<Schedule>;

  /**
   * Upcoming appointments, soonest first, for a receptionist only. The server limits them to the
   * user's own centers. A POST, so the patient's name or mobile never gets into a URL.
   */
  abstract searchAppointments(
    request: AppointmentSearchRequest,
  ): Observable<AppointmentSearchResult[]>;

  /** The organization's types, inactive ones too. */
  abstract appointmentTypes(): Observable<AppointmentType[]>;
  abstract addAppointmentType(type: NewAppointmentType): Observable<AppointmentType>;
  /** Pass the version that was read; the answer has the new one. */
  abstract saveAppointmentType(type: AppointmentType): Observable<AppointmentType>;

  /**
   * 409 `appointment.slot-taken` or `appointment.patient-overlap`; 422 `appointment.not-bookable`
   * or `appointment.patient-inactive`.
   */
  abstract bookAppointment(appointment: BookAppointment): Observable<AppointmentDetails>;
  abstract appointment(id: string): Observable<AppointmentDetails>;

  /*
   * Every change of an appointment takes the version that was read (412 when it is stale) and
   * answers with the new one. 409 `appointment.status-changed` when the appointment is no longer
   * BOOKED. An appointment is cancelled, never deleted.
   */

  /** Another doctor, time, type or length; refused like a booking. */
  abstract editAppointment(
    id: string,
    version: number,
    changes: EditAppointment,
  ): Observable<AppointmentDetails>;
  /** BOOKED to ARRIVED, for a PROVISIONAL or REGISTERED patient. */
  abstract checkIn(id: string, version: number): Observable<AppointmentDetails>;
  abstract cancelAppointment(
    id: string,
    version: number,
    reason: CancelReason,
  ): Observable<AppointmentDetails>;
  /** Another doctor or time with the same type and length; refused like a booking. */
  abstract moveAppointment(
    id: string,
    version: number,
    target: MoveAppointment,
  ): Observable<AppointmentDetails>;

  /**
   * A receptionist gets appointments of their own centers, a doctor their own; 403 for an Org
   * Admin who is not a doctor.
   */
  abstract listAppointments(query: AppointmentListQuery): Observable<AppointmentPage>;
}
