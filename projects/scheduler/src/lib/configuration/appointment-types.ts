import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { AppointmentType, MAX_APPOINTMENT_SLOTS } from '../data/scheduler.models';

/** Client code of a name another type already has; its text is under `errors.<code>` in the app. */
export const DUPLICATE_NAME_CODE = 'appointment-type.duplicate-name';

/** The lengths a type may have: 1 to 4 slots, never minutes. */
export const SLOT_COUNTS: readonly number[] = Array.from(
  { length: MAX_APPOINTMENT_SLOTS },
  (_, index) => index + 1,
);

/** The name as it is saved: no spaces around it, one space between words. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Two names are the same when these are equal: case and extra spaces do not count. */
export function nameKey(name: string): string {
  return cleanName(name).toLocaleLowerCase();
}

/**
 * A name is required and unique in the organization. `taken` has the names of the other types in
 * the same language, inactive ones included; it is asked on every check.
 */
export function typeNameValidator(taken: () => readonly string[]): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const key = nameKey(String(control.value ?? ''));
    if (!key) {
      return { required: true };
    }
    return taken().some((name) => nameKey(name) === key) ? { [DUPLICATE_NAME_CODE]: true } : null;
  };
}

/** True when deactivating this type would leave the organization without an active type. */
export function isLastActive(type: AppointmentType, types: readonly AppointmentType[]): boolean {
  return type.active && !types.some((other) => other.active && other.id !== type.id);
}
