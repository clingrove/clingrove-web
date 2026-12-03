import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { Gender } from '../organizations.models';

/**
 * Client-side checks with the same rules and error codes as tenant-admin's create request
 * (LLD-TA-01 §5, §5.6). The server stays the authority; these only save a round trip.
 */

function blank(value: unknown): boolean {
  return value == null || (typeof value === 'string' && value.trim() === '');
}

/** `digits` digits, min..max long; optional values pass (add Validators.required). */
export function digitsValidator(min: number, max: number, code: string): ValidatorFn {
  const pattern = new RegExp(`^[0-9]{${min},${max}}$`);
  return (control: AbstractControl): ValidationErrors | null =>
    blank(control.value) || pattern.test(String(control.value).trim()) ? null : { [code]: true };
}

/** CR number: digits, 1–12 (ASSUMPTION in the LLD, same as the server). */
export const commercialRegistrationValidator = digitsValidator(1, 12, 'validation.cr-number');
/** Tax registration number: exactly 9 digits. */
export const taxRegistrationValidator = digitsValidator(9, 9, 'validation.tax-number');
/** ETA activity code: digits, at most 6. */
export const etaActivityCodeValidator = digitsValidator(1, 6, 'validation.eta-activity-code');
/** Medical Syndicate number: digits, 1–8. */
export const syndicateNoValidator = digitsValidator(1, 8, 'validation.syndicate-no');

/** Today in Cairo as YYYY-MM-DD ("today" = ClingroveClock.today(Africa/Cairo)). */
export function cairoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Expiry dates may not be in the past on create (code `validation.date-in-past`). */
export function notInPastValidator(today: () => string = cairoToday): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value as string | null;
    return blank(value) || value! >= today() ? null : { 'validation.date-in-past': true };
  };
}

/** Governorate codes inside the National ID (LLD-TA-01 Appendix B, plus 88 = born abroad). */
export const NATIONAL_ID_GOVERNORATES: ReadonlySet<string> = new Set([
  '01',
  '02',
  '03',
  '04',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '21',
  '22',
  '23',
  '24',
  '25',
  '26',
  '27',
  '28',
  '29',
  '31',
  '32',
  '33',
  '34',
  '35',
  '88',
]);

export interface ParsedNationalId {
  dateOfBirth: string;
  gender: Gender;
}

/**
 * Reads an Egyptian National ID (LLD-TA-01 §5.6): 14 digits; digit 1 = century (2 → 1900s,
 * 3 → 2000s); digits 2–7 = a real YYMMDD date; digits 8–9 = governorate; digit 13 odd = male.
 * The check digit is not verified (no published algorithm). Null when invalid.
 */
export function parseNationalId(value: string | null | undefined): ParsedNationalId | null {
  const id = (value ?? '').trim();
  if (!/^[23][0-9]{13}$/.test(id)) {
    return null;
  }
  const year = (id[0] === '2' ? 1900 : 2000) + Number(id.slice(1, 3));
  const month = Number(id.slice(3, 5));
  const day = Number(id.slice(5, 7));
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  if (!NATIONAL_ID_GOVERNORATES.has(id.slice(7, 9))) {
    return null;
  }
  const iso = `${year}-${id.slice(3, 5)}-${id.slice(5, 7)}`;
  return { dateOfBirth: iso, gender: Number(id[12]) % 2 === 1 ? 'MALE' : 'FEMALE' };
}

export const nationalIdValidator: ValidatorFn = (control) =>
  blank(control.value) || parseNationalId(control.value as string)
    ? null
    : { 'doctor.national-id-invalid': true };

/**
 * On the doctor group: gender and date of birth must match the National ID
 * (R-12, code `doctor.national-id-mismatch`).
 */
export const nationalIdConsistencyValidator: ValidatorFn = (group) => {
  const value = group.value as { nationalId?: string; gender?: string; dateOfBirth?: string };
  const parsed = parseNationalId(value.nationalId);
  if (!parsed) {
    return null; // the field validator reports it
  }
  const genderOk = blank(value.gender) || value.gender === parsed.gender;
  const dobOk = blank(value.dateOfBirth) || value.dateOfBirth === parsed.dateOfBirth;
  return genderOk && dobOk ? null : { 'doctor.national-id-mismatch': true };
};

/** A list control that needs at least one item. */
export function nonEmptyListValidator(code: string): ValidatorFn {
  return (control) => {
    const value = control.value as unknown[] | null;
    return value && value.length > 0 ? null : { [code]: true };
  };
}

/** Lower-cased, trimmed name, for "unique per org" checks (`lower(name_en)`). */
export function nameKey(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}
