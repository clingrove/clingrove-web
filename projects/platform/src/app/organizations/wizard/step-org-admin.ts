import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBilingualField,
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgSelect,
  ClgSelectOption,
  FormErrorsService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { DOCTOR_TITLES, GENDERS } from '../organizations.models';
import { OrganizationWizardStore } from './organization-wizard.store';

/**
 * Step 4: the Org Admin login (LLD-TA-01 §5.4), optionally also a doctor (§5.5). The doctor's
 * specialty comes from step 2, and the center picker lists only centers offering it (R-2).
 */
@Component({
  selector: 'app-step-org-admin',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgBilingualField,
    ClgControlErrorPipe,
    ClgInput,
    ClgPhoneInput,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = form.controls;
    @let d = f.doctor.controls;
    <form class="flex flex-col gap-4" [formGroup]="form" (submit)="$event.preventDefault()">
      <section class="rounded-lg border border-ink-200 bg-surface shadow-sm">
        <header
          class="flex min-h-12 flex-wrap items-center gap-2 rounded-t-lg border-b border-ink-200 bg-ink-50 px-4 py-2.5 md:px-6"
        >
          <h3 class="text-base leading-snug">
            {{ 'organizations.wizard.steps.orgAdmin' | transloco }}
          </h3>
        </header>
        <div class="flex flex-col gap-4 p-4 md:p-6">
          <div class="grid gap-4 lg:grid-cols-3">
            <clg-bilingual-field
              class="lg:col-span-2 xl:col-span-3"
              labelKey="organizations.fields.fullName"
              arField="orgAdmin.fullNameAr"
              enField="orgAdmin.fullNameEn"
              [ar]="f.fullNameAr"
              [en]="f.fullNameEn"
            />
          </div>
          <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <clg-input
              class="xl:col-span-2"
              type="email"
              dir="ltr"
              labelKey="organizations.fields.loginEmail"
              field="orgAdmin.email"
              [formControl]="f.email"
              [error]="f.email | clgControlError"
            />
            <clg-phone-input
              labelKey="organizations.fields.mobile"
              field="orgAdmin.mobile"
              [control]="f.mobile"
            />
          </div>
          <label
            class="flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-ink-200 bg-surface px-3 py-1.5 text-sm text-ink-800 transition-colors hover:border-forest-300 hover:bg-forest-50 has-checked:border-forest-700 has-checked:bg-forest-50 has-checked:text-forest-800 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700 self-start font-medium"
          >
            <input
              type="checkbox"
              class="size-4 shrink-0 accent-forest-700 focus-visible:outline-none"
              data-testid="is-doctor"
              [formControl]="f.isDoctor"
            />
            {{ 'organizations.fields.isDoctor' | transloco }}
          </label>
        </div>
      </section>

      @if (store.isDoctor()) {
        <section class="rounded-lg border border-ink-200 bg-surface shadow-sm" data-testid="doctor">
          <header
            class="flex min-h-12 flex-wrap items-center gap-2 rounded-t-lg border-b border-ink-200 bg-ink-50 px-4 py-2.5 md:px-6"
          >
            <h3 class="text-base leading-snug">
              {{ 'organizations.wizard.orgAdmin.doctor' | transloco }}
            </h3>
          </header>
          <div class="flex flex-col gap-4 p-4 md:p-6">
            <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <clg-select
                labelKey="organizations.fields.specialty"
                placeholderKey="organizations.wizard.choose"
                field="orgAdmin.doctor.specialty"
                data-testid="doctor-specialty"
                [options]="specialtyOptions()"
                [formControl]="d.specialty"
                [error]="d.specialty | clgControlError"
              />
              <clg-select
                labelKey="organizations.fields.title"
                placeholderKey="organizations.wizard.choose"
                field="orgAdmin.doctor.title"
                [options]="titleOptions"
                [formControl]="d.title"
                [error]="d.title | clgControlError"
              />
              <clg-select
                labelKey="organizations.fields.gender"
                placeholderKey="organizations.wizard.choose"
                field="orgAdmin.doctor.gender"
                [options]="genderOptions"
                [formControl]="d.gender"
                [error]="d.gender | clgControlError"
              />
              <clg-input
                labelKey="organizations.fields.nationalId"
                field="orgAdmin.doctor.nationalId"
                dir="ltr"
                inputmode="numeric"
                autocomplete="off"
                [formControl]="d.nationalId"
                [error]="nationalIdError()"
              />
              <clg-input
                type="date"
                labelKey="organizations.fields.dateOfBirth"
                field="orgAdmin.doctor.dateOfBirth"
                [formControl]="d.dateOfBirth"
                [error]="d.dateOfBirth | clgControlError"
              />
              <clg-input
                labelKey="organizations.fields.syndicateNo"
                field="orgAdmin.doctor.syndicateNo"
                dir="ltr"
                inputmode="numeric"
                [formControl]="d.syndicateNo"
                [error]="d.syndicateNo | clgControlError"
              />
              <clg-input
                type="date"
                labelKey="organizations.fields.syndicateCardExpiry"
                field="orgAdmin.doctor.syndicateCardExpiry"
                [formControl]="d.syndicateCardExpiry"
                [error]="d.syndicateCardExpiry | clgControlError"
              />
              <clg-input
                labelKey="organizations.fields.practiceLicenseNo"
                field="orgAdmin.doctor.practiceLicenseNo"
                [formControl]="d.practiceLicenseNo"
                [error]="d.practiceLicenseNo | clgControlError"
              />
              <clg-input
                type="date"
                labelKey="organizations.fields.practiceLicenseExpiry"
                field="orgAdmin.doctor.practiceLicenseExpiry"
                [formControl]="d.practiceLicenseExpiry"
                [error]="d.practiceLicenseExpiry | clgControlError"
              />
            </div>

            <fieldset class="flex flex-col gap-2">
              <legend class="mb-1 text-sm font-medium text-ink-700">
                {{ 'organizations.fields.doctorCenters' | transloco }}
              </legend>
              @if (!store.doctorSpecialty()) {
                <p class="text-sm text-ink-600" data-testid="centers-hint">
                  {{ 'organizations.wizard.orgAdmin.chooseSpecialtyFirst' | transloco }}
                </p>
              } @else if (store.doctorCenterOptions().length === 0) {
                <p class="text-sm text-ink-600" data-testid="centers-hint">
                  {{ 'organizations.wizard.orgAdmin.noMatchingCenters' | transloco }}
                </p>
              }
              <ul class="flex flex-wrap gap-2">
                @for (center of store.doctorCenterOptions(); track center.ref) {
                  <li>
                    <label
                      class="flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-ink-200 bg-surface px-3 py-1.5 text-sm text-ink-800 transition-colors hover:border-forest-300 hover:bg-forest-50 has-checked:border-forest-700 has-checked:bg-forest-50 has-checked:text-forest-800 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700"
                    >
                      <input
                        type="checkbox"
                        class="size-4 shrink-0 accent-forest-700 focus-visible:outline-none"
                        data-testid="doctor-center"
                        [value]="center.ref"
                        [checked]="store.doctorCenters().includes(center.ref)"
                        (change)="toggleCenter(center.ref, $event)"
                      />
                      <span>{{ ar() ? center.nameAr : center.nameEn }}</span>
                    </label>
                  </li>
                }
              </ul>
              @if (formErrors.errors()['orgAdmin.doctor.centers']; as message) {
                <p
                  class="flex items-start gap-1.5 text-sm text-danger-700"
                  data-testid="doctor-centers-error"
                >
                  <svg
                    class="mt-0.5 size-4 shrink-0"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fill-rule="evenodd"
                      d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                      clip-rule="evenodd"
                    />
                  </svg>
                  <span>{{ message }}</span>
                </p>
              }
            </fieldset>
          </div>
        </section>
      }
    </form>
  `,
})
export class StepOrgAdmin {
  protected readonly store = inject(OrganizationWizardStore);
  protected readonly formErrors = inject(FormErrorsService);
  private readonly language = inject(LanguageService);
  private readonly idErrorPipe = new ClgControlErrorPipe();
  private readonly doctorErrorPipe = new ClgControlErrorPipe();

  protected readonly form = this.store.orgAdmin;
  protected readonly ar = computed(() => this.language.language() === 'ar');
  protected readonly specialtyOptions = computed<ClgSelectOption[]>(() =>
    this.store.chosenSpecialties().map((s) => ({
      value: s.key,
      label: this.ar() ? s.nameAr : s.nameEn,
    })),
  );
  protected readonly titleOptions: ClgSelectOption[] = DOCTOR_TITLES.map((t) => ({
    value: t,
    labelKey: `organizations.doctorTitle.${t}`,
  }));
  protected readonly genderOptions: ClgSelectOption[] = GENDERS.map((g) => ({
    value: g,
    labelKey: `organizations.gender.${g}`,
  }));

  /** The ID's own error, else the gender / date of birth mismatch of the doctor group (R-12). */
  protected nationalIdError(): string | null {
    const doctor = this.form.controls.doctor;
    const own = this.idErrorPipe.transform(doctor.controls.nationalId);
    if (own || !doctor.controls.nationalId.touched) {
      return own;
    }
    return this.doctorErrorPipe.transform(doctor);
  }

  protected toggleCenter(ref: string, event: Event): void {
    this.store.toggleDoctorCenter(ref, (event.target as HTMLInputElement).checked);
    this.formErrors.clear('orgAdmin.doctor.centers');
  }

  /** Shows every error of the step; true when it may be left. */
  validate(): boolean {
    this.form.markAllAsTouched();
    return this.form.valid;
  }
}
