import { FormControl } from '@angular/forms';

import {
  NID_GOVERNORATE,
  isMinor,
  parseNationalId,
  passportValidator,
  toAsciiDigits,
} from './national-id';

const TODAY = '2026-12-12';

describe('patient National ID (UX only, LLD-PAT-01 §6.1)', () => {
  it('reads date of birth and gender, Arabic-Indic digits included', () => {
    expect(parseNationalId('٢٩٠٠١١٥٠١٠١٢٣٤', TODAY)).toEqual({
      ok: true,
      digits: '29001150101234',
      facts: { dateOfBirth: '1990-01-15', gender: 'MALE' },
    });
    expect(parseNationalId('31506100112345', TODAY)).toEqual(
      jasmine.objectContaining({
        ok: true,
        facts: { dateOfBirth: '2015-06-10', gender: 'FEMALE' },
      }),
    );
  });

  it('accepts 88 (born abroad) and refuses an unknown governorate', () => {
    expect(parseNationalId('29001158801234', TODAY).ok).toBeTrue();
    expect(parseNationalId('29001159901234', TODAY)).toEqual({ ok: false, code: NID_GOVERNORATE });
  });

  it('refuses a wrong length, century, impossible or future date', () => {
    expect(parseNationalId('2900115010123', TODAY)).toEqual(
      jasmine.objectContaining({ code: 'validation.national-id-length' }),
    );
    expect(parseNationalId('49001150101234', TODAY)).toEqual(
      jasmine.objectContaining({ code: 'validation.national-id-century' }),
    );
    expect(parseNationalId('29002300101234', TODAY)).toEqual(
      jasmine.objectContaining({ code: 'validation.national-id-date' }),
    );
    expect(parseNationalId('32701010101234', TODAY)).toEqual(
      jasmine.objectContaining({ code: 'validation.national-id-date' }),
    );
  });

  it('is a minor until the 18th birthday', () => {
    expect(isMinor('2008-12-13', TODAY)).toBeTrue();
    expect(isMinor('2008-12-12', TODAY)).toBeFalse();
    expect(isMinor('1990-01-15', TODAY)).toBeFalse();
  });

  it('converts digits and checks passports', () => {
    expect(toAsciiDigits(' ۱۲ ٣٤ ')).toBe('1234');
    expect(passportValidator(new FormControl('a12 345-6'))).toBeNull();
    expect(passportValidator(new FormControl('A1234'))).toEqual({
      'patient.passport-invalid': true,
    });
    expect(passportValidator(new FormControl('A12#3456'))).toEqual({
      'patient.passport-invalid': true,
    });
  });
});
