import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { Gender } from './intake.models';

/**
 * The desk's client checks (clinic RegisterStore, LLD-PAT-01 §6.1), for the check-in forms. UX
 * only: the server runs the same rules and decides. Values are never logged.
 */

/** Today in Cairo, YYYY-MM-DD. */
export function cairoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Spaces trimmed and collapsed. */
export function collapse(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

/** Collapsed, or undefined when empty. */
export function opt(value: string | null | undefined): string | undefined {
  const v = collapse(value);
  return v === '' ? undefined : v;
}

/** Arabic-Indic (and Persian) digits → ASCII; spaces removed. */
export function toAsciiDigits(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, '');
}

export const NID_LENGTH = 'validation.national-id-length';
export const NID_CENTURY = 'validation.national-id-century';
export const NID_DATE = 'validation.national-id-date';

export interface NationalIdFacts {
  /** YYYY-MM-DD. */
  dateOfBirth: string;
  gender: Gender;
}

export type NationalIdCheck =
  { ok: true; digits: string; facts: NationalIdFacts } | { ok: false; code: string };

const CENTURIES: Readonly<Record<string, number>> = { '2': 1900, '3': 2000 };

/**
 * Egyptian National ID: 14 digits (Arabic-Indic allowed), century 2 or 3, a real birth date not
 * in the future; digit 13 gives the gender. Governorate and check digit are left to the server.
 */
export function parseNationalId(
  value: string | null | undefined,
  today: string = cairoToday(),
): NationalIdCheck {
  const id = toAsciiDigits(value);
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
    digits: id,
    facts: { dateOfBirth: iso, gender: Number(id[12]) % 2 === 1 ? 'MALE' : 'FEMALE' },
  };
}

/** Under 18 at `today` (LLD-PAT-01 §6.3). Dates are YYYY-MM-DD. */
export function isMinor(dateOfBirth: string, today: string = cairoToday()): boolean {
  const limit = `${Number(today.slice(0, 4)) - 18}${today.slice(4)}`;
  return dateOfBirth > limit;
}

/** Control validator; empty passes (add Validators.required). */
export function nationalIdValidator(today: () => string = cairoToday): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = (control.value as string | null) ?? '';
    if (value.trim() === '') {
      return null;
    }
    const check = parseNationalId(value, today());
    return check.ok ? null : { [check.code]: true };
  };
}

/** Passport: 6–20 letters or digits once spaces and dashes are dropped (ASSUMPTION, §6.1). */
export function normalizePassport(value: string | null | undefined): string {
  return (value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export const passportValidator: ValidatorFn = (control) => {
  const value = (control.value as string | null) ?? '';
  if (value.trim() === '') {
    return null;
  }
  return /^[A-Z0-9]{6,20}$/.test(normalizePassport(value)) && !/[^A-Za-z0-9\s-]/.test(value.trim())
    ? null
    : { 'patient.passport-invalid': true };
};

/** Arabic letters and spaces; at least first and second name. */
export const arabicNameValidator: ValidatorFn = (control) => {
  const value = collapse(control.value as string);
  if (value === '') {
    return null;
  }
  // Tashkeel (combining marks) is allowed and ignored.
  if (!/^[ء-ي٠-٩ـ ]+$/u.test(value.replace(/\p{Mn}/gu, ''))) {
    return { 'patient.name-ar-invalid': true };
  }
  return value.split(' ').length < 2 ? { 'patient.name-ar-too-short': true } : null;
};

/** English letters, spaces and . ' - */
export const englishNameValidator: ValidatorFn = (control) => {
  const value = collapse(control.value as string);
  return value === '' || /^[A-Za-z][A-Za-z .'-]*$/.test(value)
    ? null
    : { 'patient.name-en-invalid': true };
};

/** A date of birth not in the future. */
export function notFutureValidator(today: () => string = cairoToday): ValidatorFn {
  return (control) => {
    const value = control.value as string;
    return value && value > today() ? { 'patient.date-of-birth-invalid': true } : null;
  };
}

/** Drops undefined members so the body only carries what was entered. */
export function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}
