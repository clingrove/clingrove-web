import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Client-side checks with the same rules and error codes as tenant-admin (LLD-TA-01 §5.1, §5.3).
 * The server stays the authority; these only save a round trip.
 */

function blank(value: unknown): boolean {
  return value == null || (typeof value === 'string' && value.trim() === '');
}

/** Digits only, min..max long; optional values pass (add Validators.required). */
export function digitsValidator(min: number, max: number, code: string): ValidatorFn {
  const pattern = new RegExp(`^[0-9]{${min},${max}}$`);
  return (control: AbstractControl): ValidationErrors | null =>
    blank(control.value) || pattern.test(String(control.value).trim()) ? null : { [code]: true };
}

/** Tax registration number: exactly 9 digits. */
export const taxRegistrationValidator = digitsValidator(9, 9, 'validation.tax-number');
/** ETA activity code: digits, at most 6. */
export const etaActivityCodeValidator = digitsValidator(1, 6, 'validation.eta-activity-code');

/** Today in Cairo as YYYY-MM-DD ("today" = ClingroveClock.today(Africa/Cairo)). */
export function cairoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * An expiry date may not be in the past (`validation.date-in-past`), except the date already
 * stored: the server only checks a new or changed date.
 */
export function notInPastValidator(
  stored: () => string | null = () => null,
  today: () => string = cairoToday,
): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value as string | null;
    if (blank(value) || value === stored() || value! >= today()) {
      return null;
    }
    return { 'validation.date-in-past': true };
  };
}

/** A list control that needs at least one item. */
export function nonEmptyListValidator(code: string): ValidatorFn {
  return (control) => {
    const value = control.value as unknown[] | null;
    return value && value.length > 0 ? null : { [code]: true };
  };
}

/** Empty strings become null, for optional fields. */
export function orNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}
