import { ChangeDetectorRef, DestroyRef, Pipe, PipeTransform, inject } from '@angular/core';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { TranslocoService } from '@jsverse/transloco';
import { Subscription } from 'rxjs';

/** Angular's built-in validator names mapped to the server's error codes (LLD-PLT-03 §5). */
const BUILT_IN_CODES: Readonly<Record<string, string>> = {
  required: 'validation.not-blank',
  maxlength: 'validation.size',
  minlength: 'validation.size',
  email: 'validation.email',
  pattern: 'validation.pattern',
};

/** Translation key of an error code: Problem Details codes and client codes share `errors.<code>`. */
export function errorKey(code: string): string {
  return `errors.${code}`;
}

/** The first error code of a set of validation errors, as the server would name it. */
export function firstErrorCode(errors: ValidationErrors | null | undefined): string | null {
  const name = errors ? Object.keys(errors)[0] : undefined;
  return name ? (BUILT_IN_CODES[name] ?? name) : null;
}

/**
 * The error code to show for a control: only once the user has touched it (or a step marked
 * it), so empty forms don't start red.
 */
export function controlErrorCode(control: AbstractControl | null | undefined): string | null {
  if (!control || !control.invalid || !control.touched) {
    return null;
  }
  return firstErrorCode(control.errors);
}

/**
 * `control | clgControlError` → the translated client-side error of a control, or null.
 * Impure, and it marks its view for check on every event of the control (touched, status,
 * value), so OnPush views show errors set from code, e.g. by markAllAsTouched() on "Next".
 */
@Pipe({ name: 'clgControlError', pure: false })
export class ClgControlErrorPipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);
  private readonly cdr = inject(ChangeDetectorRef, { optional: true });
  private watched: AbstractControl | null = null;
  private subscription?: Subscription;

  constructor() {
    // Also works for instances made with "new" in a component's field initializer.
    inject(DestroyRef).onDestroy(() => this.subscription?.unsubscribe());
  }

  transform(control: AbstractControl | null | undefined): string | null {
    this.watch(control ?? null);
    const code = controlErrorCode(control);
    return code ? this.transloco.translate(errorKey(code)) : null;
  }

  private watch(control: AbstractControl | null): void {
    if (control === this.watched) {
      return;
    }
    this.subscription?.unsubscribe();
    this.watched = control;
    this.subscription = control?.events.subscribe(() => this.cdr?.markForCheck());
  }
}
