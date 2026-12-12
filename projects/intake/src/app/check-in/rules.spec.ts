import { FormControl } from '@angular/forms';

import { ADULT_NID, MINOR_NID, TODAY } from '../testing';
import {
  arabicNameValidator,
  englishNameValidator,
  isMinor,
  parseNationalId,
  passportValidator,
} from './rules';

describe('check-in rules (same as the desk)', () => {
  it('reads date of birth and gender from a National ID, Arabic-Indic digits too', () => {
    expect(parseNationalId(ADULT_NID, TODAY)).toEqual({
      ok: true,
      digits: ADULT_NID,
      facts: { dateOfBirth: '1990-05-15', gender: 'MALE' },
    });
    const arabic = '٢٩٠٠٥١٥٠١٠٠١٩١';
    expect(parseNationalId(arabic, TODAY).ok).toBeTrue();
    expect(parseNationalId(MINOR_NID, TODAY)).toEqual(
      jasmine.objectContaining({ facts: { dateOfBirth: '2015-03-10', gender: 'FEMALE' } }),
    );
  });

  it('rejects a short ID, a wrong century and an impossible date', () => {
    expect(parseNationalId('2900515', TODAY)).toEqual({
      ok: false,
      code: 'validation.national-id-length',
    });
    expect(parseNationalId('19005150100191', TODAY)).toEqual({
      ok: false,
      code: 'validation.national-id-century',
    });
    expect(parseNationalId('29002300100191', TODAY)).toEqual({
      ok: false,
      code: 'validation.national-id-date',
    });
  });

  it('a person is a minor until their 18th birthday', () => {
    expect(isMinor('2008-12-13', TODAY)).toBeTrue();
    expect(isMinor('2008-12-12', TODAY)).toBeFalse();
  });

  it('checks names and passports like the desk', () => {
    const check = (v: string, fn = arabicNameValidator) => fn(new FormControl(v));
    expect(check('محمد أحمد')).toBeNull();
    expect(check('محمد')).toEqual({ 'patient.name-ar-too-short': true });
    expect(check('Mohamed Ahmed')).toEqual({ 'patient.name-ar-invalid': true });
    expect(check('Mohamed Ahmed', englishNameValidator)).toBeNull();
    expect(check('محمد', englishNameValidator)).toEqual({ 'patient.name-en-invalid': true });
    expect(check('A1234567', passportValidator)).toBeNull();
    expect(check('A1', passportValidator)).toEqual({ 'patient.passport-invalid': true });
  });
});
