import { HttpErrorResponse } from '@angular/common/http';
import { ProblemDetails, ProblemFieldError, problemDetailsOf } from '@clingrove/ui';

/** Wizard steps, in order. */
export const STEP_ORGANIZATION = 0;
export const STEP_SPECIALTIES = 1;
export const STEP_CENTERS = 2;
export const STEP_ORG_ADMIN = 3;
export const STEP_REVIEW = 4;

/** Codes the server sends without a field, and the field they belong to (LLD-TA-01 §6, §9.3). */
const CODE_FIELDS: Readonly<Record<string, string>> = {
  'organization.duplicate-cr': 'organization.commercialRegistrationNo',
  'user.email-taken': 'orgAdmin.email',
  'doctor.specialty-invalid': 'orgAdmin.doctor.specialty',
  'doctor.center-specialty-mismatch': 'orgAdmin.doctor.centers',
  'doctor.duplicate-national-id': 'orgAdmin.doctor.nationalId',
  'doctor.duplicate-syndicate-no': 'orgAdmin.doctor.syndicateNo',
  'doctor.national-id-invalid': 'orgAdmin.doctor.nationalId',
  'doctor.national-id-mismatch': 'orgAdmin.doctor.nationalId',
};

/** The step a request field path belongs to, e.g. `centers[0].phone` → step 3 (index 2). */
export function stepOfField(field: string): number | null {
  const root = field.split(/[.[]/, 1)[0];
  switch (root) {
    case 'organization':
      return STEP_ORGANIZATION;
    case 'specialties':
      return STEP_SPECIALTIES;
    case 'centers':
      return STEP_CENTERS;
    case 'orgAdmin':
      return STEP_ORG_ADMIN;
    default:
      return null;
  }
}

export interface WizardError {
  problem: ProblemDetails;
  /** Field errors to show, with codes; messages filled in by the caller's translation. */
  fields: ProblemFieldError[];
  /** First step with a field error, or null when the error belongs to no field. */
  step: number | null;
  /** Network failure, 5xx or a request still in flight: retry with the same Idempotency-Key. */
  retryable: boolean;
}

/** Reads a failed create into what the wizard shows: field errors per step, or a general error. */
export function wizardError(error: HttpErrorResponse): WizardError {
  const problem = problemDetailsOf(error);
  const retryable = error.status === 0 || error.status >= 500 || problem.code === 'common.conflict';
  let fields = (problem.errors ?? []).filter((e) => stepOfField(e.field) !== null);
  if (fields.length === 0 && problem.code && CODE_FIELDS[problem.code]) {
    fields = [{ field: CODE_FIELDS[problem.code], code: problem.code, message: problem.detail }];
  }
  const steps = fields.map((e) => stepOfField(e.field)).filter((s): s is number => s !== null);
  return {
    problem,
    fields,
    step: steps.length ? Math.min(...steps) : null,
    retryable,
  };
}
