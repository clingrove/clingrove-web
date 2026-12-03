import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { ClgInput } from '../components/input.component';
import { ClgControlErrorPipe } from './control-error';
import { toNationalPhone } from './egyptian-phone';

/**
 * Egyptian phone field: always left-to-right, numeric keyboard, a national-form placeholder.
 * On blur the value is tidied to the national form (e.g. `+20 100 123 4567` → `01001234567`).
 * Pair the control with egyptianMobileValidator or egyptianPhoneValidator.
 */
@Component({
  selector: 'clg-phone-input',
  imports: [ClgInput, ReactiveFormsModule, ClgControlErrorPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-input
      type="tel"
      dir="ltr"
      inputmode="tel"
      autocomplete="off"
      [labelKey]="labelKey()"
      [field]="field()"
      [placeholder]="kind() === 'mobile' ? '01XXXXXXXXX' : '01XXXXXXXXX / 02XXXXXXXX'"
      [formControl]="control()"
      [error]="control() | clgControlError"
      (focusout)="tidy()"
    />
  `,
})
export class ClgPhoneInput {
  readonly control = input.required<FormControl<string>>();
  readonly labelKey = input<string>();
  /** Server field path, for the server's field errors. */
  readonly field = input<string>('');
  /** `mobile` only, or `any` (mobile or landline): changes the placeholder only. */
  readonly kind = input<'mobile' | 'any'>('mobile');

  protected tidy(): void {
    const control = this.control();
    const national = toNationalPhone(control.value);
    if (national !== control.value) {
      control.setValue(national);
    }
  }
}
