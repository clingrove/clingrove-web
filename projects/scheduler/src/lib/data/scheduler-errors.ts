import { HttpErrorResponse } from '@angular/common/http';
import { problemDetailsOf } from '@clingrove/ui';

/** 409 code of a change refused because booked appointments depend on the current hours. */
export const HAS_APPOINTMENTS_CODE = 'schedule.has-appointments';

/** How many appointments blocked a refused change; null when the error is anything else. */
export function affectedCountOf(error: unknown): number | null {
  if (
    !(error instanceof HttpErrorResponse) ||
    error.status !== 409 ||
    problemDetailsOf(error).code !== HAS_APPOINTMENTS_CODE
  ) {
    return null;
  }
  const body = typeof error.error === 'string' ? JSON.parse(error.error) : error.error;
  return typeof body.affectedCount === 'number' ? body.affectedCount : 0;
}

/**
 * Why an appointment was refused. Each has a text under `errors.<code>` in the app's
 * `assets/i18n/{ar,en}.json`; a stale version (412) uses `errors.common.precondition-failed`.
 */
export const APPOINTMENT_ERRORS = {
  /** 409: another appointment of the doctor holds one of the slots. */
  slotTaken: 'appointment.slot-taken',
  /** 409: the patient has another appointment at that time. */
  patientOverlap: 'appointment.patient-overlap',
  /** 409: no longer BOOKED (arrived or cancelled meanwhile). */
  statusChanged: 'appointment.status-changed',
  /** 422: outside the doctor's hours, across a break, in the past, or an inactive type. */
  notBookable: 'appointment.not-bookable',
  /** 422: the patient is INACTIVE. */
  patientInactive: 'appointment.patient-inactive',
} as const;

export type AppointmentErrorCode = (typeof APPOINTMENT_ERRORS)[keyof typeof APPOINTMENT_ERRORS];

export const STALE_VERSION_CODE = 'common.precondition-failed';

const APPOINTMENT_STATUS: Readonly<Record<AppointmentErrorCode, number>> = {
  [APPOINTMENT_ERRORS.slotTaken]: 409,
  [APPOINTMENT_ERRORS.patientOverlap]: 409,
  [APPOINTMENT_ERRORS.statusChanged]: 409,
  [APPOINTMENT_ERRORS.notBookable]: 422,
  [APPOINTMENT_ERRORS.patientInactive]: 422,
};

/** HTTP status of an appointment error code. */
export function appointmentErrorStatus(code: AppointmentErrorCode): number {
  return APPOINTMENT_STATUS[code];
}

/**
 * The code of a refused booking or change: one of APPOINTMENT_ERRORS, STALE_VERSION_CODE for any
 * 412, or null when the error is something else.
 */
export function appointmentErrorOf(
  error: unknown,
): AppointmentErrorCode | typeof STALE_VERSION_CODE | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  if (error.status === 412) {
    return STALE_VERSION_CODE;
  }
  const code = problemDetailsOf(error).code as AppointmentErrorCode;
  return APPOINTMENT_STATUS[code] === error.status ? code : null;
}

/** The translation key of the message for such an error, or null. */
export function appointmentErrorKey(error: unknown): string | null {
  const code = appointmentErrorOf(error);
  return code ? `errors.${code}` : null;
}
