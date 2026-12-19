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

export { cairoToday, nonEmptyListValidator, notInPastValidator, orNull } from '@clingrove/ui';
