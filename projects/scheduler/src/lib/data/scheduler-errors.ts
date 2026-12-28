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
