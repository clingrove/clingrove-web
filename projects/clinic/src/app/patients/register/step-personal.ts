import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { ClgControlErrorPipe, ClgInput, ClgSelect, ClgSelectOption } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { PatientsApi } from '../patients-api';
import { MARITAL_STATUSES } from './register.models';
import { RegisterStore, arabicNameValidator, collapse } from './register.store';
import { ScanMark } from './scan-mark';

/**
 * Step 2 — Personal: Arabic and English names (English suggested from the Arabic by the server's
 * local dictionary, always editable), gender and date of birth (locked when they come from a
 * National ID), marital status and occupation.
 */
@Component({
  selector: 'app-step-personal',
  imports: [ReactiveFormsModule, TranslocoPipe, ClgControlErrorPipe, ClgInput, ClgSelect, ScanMark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = store.personal.controls;
    <form
      class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
      novalidate
      autocomplete="off"
      [formGroup]="store.personal"
      (submit)="$event.preventDefault()"
    >
      <div class="grid gap-4 sm:grid-cols-2">
        <clg-input
          appScanMark="nameAr"
          labelKey="patients.fields.nameAr"
          field="nameAr"
          dir="rtl"
          lang="ar"
          [formControl]="f.nameAr"
          [error]="f.nameAr | clgControlError"
          (focusout)="suggestEnglish()"
        />
        <div class="flex flex-col gap-1">
          <clg-input
            labelKey="patients.register.personal.nameEn"
            field="nameEn"
            dir="ltr"
            lang="en"
            [formControl]="f.nameEn"
            [error]="f.nameEn | clgControlError"
          />
          @if (suggested()) {
            <p class="text-xs text-ink-600" data-testid="name-suggested">
              {{ 'patients.register.personal.suggested' | transloco }}
            </p>
          }
        </div>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <clg-select
          labelKey="patients.register.personal.gender"
          placeholderKey="patients.register.choose"
          field="gender"
          [options]="genderOptions"
          [formControl]="f.gender"
          [error]="f.gender | clgControlError"
        />
        <clg-input
          type="date"
          labelKey="patients.register.personal.dateOfBirth"
          field="dateOfBirth"
          [formControl]="f.dateOfBirth"
          [error]="f.dateOfBirth | clgControlError"
        />
      </div>
      @if (store.fromNationalId()) {
        <p class="text-xs text-ink-600" data-testid="locked-hint">
          {{ 'patients.register.personal.locked' | transloco }}
        </p>
      }
      <div class="grid gap-4 sm:grid-cols-2">
        <clg-select
          appScanMark="maritalStatus"
          labelKey="patients.register.personal.maritalStatus"
          placeholderKey="patients.register.optional"
          field="maritalStatus"
          [options]="maritalOptions"
          [formControl]="f.maritalStatus"
        />
        <clg-input
          appScanMark="occupation"
          labelKey="patients.register.personal.occupation"
          field="occupation"
          [formControl]="f.occupation"
          [error]="f.occupation | clgControlError"
        />
      </div>
    </form>
  `,
})
export class StepPersonal {
  protected readonly store = inject(RegisterStore);
  private readonly api = inject(PatientsApi);
  private readonly destroyRef = inject(DestroyRef);

  /** The English name shown is the server's suggestion, not typed. */
  protected readonly suggested = signal(false);
  private suggestion: string | null = null;

  constructor() {
    this.store.personal.controls.nameEn.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => {
        if (value !== this.suggestion) {
          this.suggested.set(false);
        }
      });
  }

  protected readonly genderOptions: readonly ClgSelectOption[] = [
    { value: 'MALE', labelKey: 'patients.register.gender.MALE' },
    { value: 'FEMALE', labelKey: 'patients.register.gender.FEMALE' },
  ];
  protected readonly maritalOptions: readonly ClgSelectOption[] = MARITAL_STATUSES.map((m) => ({
    value: m,
    labelKey: `patients.register.marital.${m}`,
  }));

  /** Suggests the English name once the Arabic one is valid and no English name is typed. */
  protected suggestEnglish(): void {
    const { nameAr, nameEn } = this.store.personal.controls;
    const arabic = collapse(nameAr.value);
    if (!arabic || arabicNameValidator(nameAr) || (collapse(nameEn.value) && !this.suggested())) {
      return;
    }
    this.api
      .transliterate(arabic)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (english) => {
          if (english && (!collapse(nameEn.value) || this.suggested())) {
            this.suggestion = english;
            nameEn.setValue(english);
            this.suggested.set(true);
          }
        },
        error: () => undefined, // the receptionist types it
      });
  }

  validate(): boolean {
    return this.store.validate('personal');
  }
}
