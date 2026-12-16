import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import {
  ClgControlErrorPipe,
  ClgInput,
  ClgSectionCard,
  ClgSelect,
  ClgSelectOption,
} from '@clingrove/ui';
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
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgControlErrorPipe,
    ClgInput,
    ClgSelect,
    ScanMark,
    ClgSectionCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = store.personal.controls;
    <clg-section-card titleKey="patients.register.steps.personal">
      <form
        class="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
        novalidate
        autocomplete="off"
        [formGroup]="store.personal"
        (submit)="$event.preventDefault()"
      >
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
            <p class="text-sm text-ink-600" data-testid="name-suggested">
              {{ 'patients.register.personal.suggested' | transloco }}
            </p>
          }
        </div>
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
        @if (store.fromNationalId()) {
          <p
            class="col-span-full flex items-start gap-1.5 text-sm text-ink-600"
            data-testid="locked-hint"
          >
            <svg
              class="mt-0.5 size-4 shrink-0"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fill-rule="evenodd"
                d="M10 1a4.5 4.5 0 0 0-4.5 4.5V9H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-.5V5.5A4.5 4.5 0 0 0 10 1Zm3 8V5.5a3 3 0 1 0-6 0V9h6Z"
                clip-rule="evenodd"
              />
            </svg>
            <span>{{ 'patients.register.personal.locked' | transloco }}</span>
          </p>
        }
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
      </form>
    </clg-section-card>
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
