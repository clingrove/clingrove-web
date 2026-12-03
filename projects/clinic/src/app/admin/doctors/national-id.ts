import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { Gender } from '../admin.models';
import { cairoToday } from '../validators';

/**
 * Egyptian National ID, client side (LLD-TA-01 §5.6, R-12): 14 digits; digit 1 = century
 * (2 = 1900s, 3 = 2000s); digits 2–7 = a real date YYMMDD; digit 13 odd = male, even = female.
 * The governorate digits and the check digit are left to the server. The server stays the
 * authority; these checks only save a round trip. Values are never logged.
 */

/** Error codes, translated as `errors.<code>`. */
export const NID_LENGTH = 'validation.national-id-length';
export const NID_CENTURY = 'validation.national-id-century';
export const NID_DATE = 'validation.national-id-date';
export const NID_MISMATCH = 'doctor.national-id-mismatch';

export interface NationalIdFacts {
  /** YYYY-MM-DD. */
  dateOfBirth: string;
  gender: Gender;
}

export type NationalIdCheck =
  | { ok: true; facts: NationalIdFacts }
  | { ok: false; code: typeof NID_LENGTH | typeof NID_CENTURY | typeof NID_DATE };

const CENTURIES: Readonly<Record<string, number>> = { '2': 1900, '3': 2000 };

/** Reads the birth date and gender out of a National ID, or says what is wrong with it. */
export function checkNationalId(value: string, today: string = cairoToday()): NationalIdCheck {
  const id = value.trim();
  if (!/^[0-9]{14}$/.test(id)) {
    return { ok: false, code: NID_LENGTH };
  }
  const century = CENTURIES[id[0]];
  if (century === undefined) {
    return { ok: false, code: NID_CENTURY };
  }
  const year = century + Number(id.slice(1, 3));
  const month = Number(id.slice(3, 5));
  const day = Number(id.slice(5, 7));
  const date = new Date(Date.UTC(year, month - 1, day));
  const real =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  const iso = `${year}-${id.slice(3, 5)}-${id.slice(5, 7)}`;
  if (!real || iso > today) {
    return { ok: false, code: NID_DATE };
  }
  return {
    ok: true,
    facts: { dateOfBirth: iso, gender: Number(id[12]) % 2 === 1 ? 'MALE' : 'FEMALE' },
  };
}

/** Control validator: format, century and date. Empty passes (add Validators.required). */
export function nationalIdValidator(today: () => string = cairoToday): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = (control.value as string | null) ?? '';
    if (value.trim() === '') {
      return null;
    }
    const check = checkNationalId(value, today());
    return check.ok ? null : { [check.code]: true };
  };
}

/**
 * Group validator (R-12): a well-formed National ID must agree with the gender and date of
 * birth controls. Puts `doctor.national-id-mismatch` on the group.
 */
export function nationalIdMatchValidator(
  names: { nationalId: string; gender: string; dateOfBirth: string } = {
    nationalId: 'nationalId',
    gender: 'gender',
    dateOfBirth: 'dateOfBirth',
  },
  today: () => string = cairoToday,
): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const id = ((group.get(names.nationalId)?.value as string | null) ?? '').trim();
    const gender = group.get(names.gender)?.value as string | null;
    const dob = group.get(names.dateOfBirth)?.value as string | null;
    if (!id) {
      return null;
    }
    const check = checkNationalId(id, today());
    if (!check.ok) {
      return null; // the control shows its own error
    }
    const wrongGender = !!gender && gender !== check.facts.gender;
    const wrongDate = !!dob && dob !== check.facts.dateOfBirth;
    return wrongGender || wrongDate ? { [NID_MISMATCH]: true } : null;
  };
}
