import { HttpErrorResponse } from '@angular/common/http';

import {
  STEP_CENTERS,
  STEP_ORGANIZATION,
  STEP_ORG_ADMIN,
  STEP_SPECIALTIES,
  stepOfField,
  wizardError,
} from './server-errors';

const fail = (status: number, body: object | null) =>
  new HttpErrorResponse({ status, error: body, statusText: 'x' });

describe('wizard server errors', () => {
  it('maps request paths to steps', () => {
    expect(stepOfField('organization.taxRegistrationNo')).toBe(STEP_ORGANIZATION);
    expect(stepOfField('specialties[1]')).toBe(STEP_SPECIALTIES);
    expect(stepOfField('centers[0].phone')).toBe(STEP_CENTERS);
    expect(stepOfField('orgAdmin.doctor.nationalId')).toBe(STEP_ORG_ADMIN);
    expect(stepOfField('Idempotency-Key')).toBeNull();
  });

  it('400 field errors: the earliest step with an error', () => {
    const mapped = wizardError(
      fail(400, {
        code: 'common.validation-failed',
        errors: [
          { field: 'orgAdmin.mobile', code: 'validation.egyptian-mobile' },
          { field: 'centers[0].nameEn', code: 'center.duplicate-name' },
        ],
      }),
    );
    expect(mapped.step).toBe(STEP_CENTERS);
    expect(mapped.fields.length).toBe(2);
    expect(mapped.retryable).toBeFalse();
  });

  it('409 / 422 codes without a field go to the field they are about', () => {
    expect(wizardError(fail(409, { code: 'organization.duplicate-cr' }))).toEqual(
      jasmine.objectContaining({
        step: STEP_ORGANIZATION,
        fields: [jasmine.objectContaining({ field: 'organization.commercialRegistrationNo' })],
      }),
    );
    expect(wizardError(fail(409, { code: 'user.email-taken' })).fields[0].field).toBe(
      'orgAdmin.email',
    );
    expect(
      wizardError(fail(422, { code: 'doctor.center-specialty-mismatch' })).fields[0].field,
    ).toBe('orgAdmin.doctor.centers');
  });

  it('other errors belong to no step; 5xx, network and in-flight can be retried as is', () => {
    expect(wizardError(fail(409, { code: 'common.idempotency-conflict' })).step).toBeNull();
    expect(wizardError(fail(409, { code: 'common.conflict' })).retryable).toBeTrue();
    expect(wizardError(fail(503, null)).retryable).toBeTrue();
    expect(wizardError(fail(0, null)).retryable).toBeTrue();
  });
});
