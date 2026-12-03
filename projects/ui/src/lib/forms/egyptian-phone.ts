import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Egyptian mobile, national form (LLD-TA-01 §5.6). */
export const EGYPTIAN_MOBILE = /^01[0125][0-9]{8}$/;
/** Egyptian landline, national form (LLD-TA-01 §5.6, ASSUMPTION). */
export const EGYPTIAN_LANDLINE = /^0[2-9][0-9]{7,8}$/;

/**
 * National form of an Egyptian number as typed: spaces, dashes and brackets dropped,
 * `+20` / `0020` / `20` + 10 digits turned into the leading `0`. Arabic-Indic digits become ASCII.
 */
export function toNationalPhone(value: string | null | undefined): string {
  let digits = (value ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\s\-().]/g, '');
  if (digits.startsWith('+20')) {
    digits = '0' + digits.slice(3);
  } else if (digits.startsWith('0020')) {
    digits = '0' + digits.slice(4);
  } else if (digits.startsWith('20') && digits.length === 12) {
    digits = '0' + digits.slice(2);
  }
  return digits;
}

export function isEgyptianMobile(value: string | null | undefined): boolean {
  return EGYPTIAN_MOBILE.test(toNationalPhone(value));
}

export function isEgyptianPhone(value: string | null | undefined): boolean {
  const national = toNationalPhone(value);
  return EGYPTIAN_MOBILE.test(national) || EGYPTIAN_LANDLINE.test(national);
}

function phoneValidator(test: (v: string) => boolean, code: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value as string | null;
    if (value == null || value.trim() === '') {
      return null; // add Validators.required when the field is required
    }
    return test(value) ? null : { [code]: true };
  };
}

/** Same rule and error code as the server's @EgyptianMobile. */
export const egyptianMobileValidator: ValidatorFn = phoneValidator(
  isEgyptianMobile,
  'validation.egyptian-mobile',
);

/** Same rule and error code as the server's @EgyptianPhone (mobile or landline). */
export const egyptianPhoneValidator: ValidatorFn = phoneValidator(
  isEgyptianPhone,
  'validation.egyptian-phone',
);
