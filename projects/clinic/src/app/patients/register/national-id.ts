import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { NationalIdFacts, checkNationalId } from '../../admin/doctors/national-id';
import { cairoToday } from '../../admin/validators';
import { GOVERNORATES, NID_ABROAD } from './reference';

/**
 * Egyptian National ID for patients (LLD-PAT-01 §6.1), in the browser for UX only — the
 * server's NationalIdParser is the truth: Arabic-Indic digits converted, 14 digits, century,
 * a real date not in the future, a known governorate code (or 88, abroad); digit 13 gives the
 * gender. The check digit is not verified. Values are never logged.
 */

export const NID_GOVERNORATE = 'validation.national-id-governorate';

const NID_CODES = new Set([...GOVERNORATES.map((g) => g.nidCode), NID_ABROAD]);

/** Arabic-Indic (and Persian) digits → ASCII; spaces removed. */
export function toAsciiDigits(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, '');
}

export type PatientNationalIdCheck =
  { ok: true; digits: string; facts: NationalIdFacts } | { ok: false; code: string };

export function parseNationalId(
  value: string | null | undefined,
  today: string = cairoToday(),
): PatientNationalIdCheck {
  const digits = toAsciiDigits(value);
  const check = checkNationalId(digits, today);
  if (!check.ok) {
    return check;
  }
  if (!NID_CODES.has(digits.slice(7, 9))) {
    return { ok: false, code: NID_GOVERNORATE };
  }
  return { ok: true, digits, facts: check.facts };
}

/** Under 18 at `today` (LLD-PAT-01 §6.3). Dates are YYYY-MM-DD. */
export function isMinor(dateOfBirth: string, today: string = cairoToday()): boolean {
  const limit = `${Number(today.slice(0, 4)) - 18}${today.slice(4)}`;
  return dateOfBirth > limit;
}

/** Control validator; empty passes (add Validators.required). */
export function patientNationalIdValidator(today: () => string = cairoToday): ValidatorFn {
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
