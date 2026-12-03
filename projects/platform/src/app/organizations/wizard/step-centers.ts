import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBilingualField,
  ClgButton,
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgSelect,
  ClgSelectOption,
  FormErrorsService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { CenterForm, OrganizationWizardStore } from './organization-wizard.store';

/** Step 3: one card per center; its specialties come from step 2 only (LLD-TA-01 §5.3). */
@Component({
  selector: 'app-step-centers',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgBilingualField,
    ClgButton,
    ClgControlErrorPipe,
    ClgInput,
    ClgPhoneInput,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-4">
      @for (center of store.centers.controls; track center.controls.ref.value; let i = $index) {
        @let c = center.controls;
        <article
          class="flex flex-col gap-4 rounded-lg border border-slate-200 p-4"
          data-testid="center-card"
        >
          <header class="flex items-center gap-3">
            <h3 class="flex-1 text-base font-semibold text-slate-800">
              {{ 'organizations.wizard.centers.card' | transloco: { n: i + 1 } }}
            </h3>
            @if (store.centers.length > 1) {
              <button
                type="button"
                class="text-sm text-red-700 hover:underline"
                data-testid="remove-center"
                (click)="store.removeCenter(i)"
              >
                {{ 'organizations.wizard.remove' | transloco }}
              </button>
            }
          </header>
          <clg-bilingual-field
            labelKey="organizations.fields.centerName"
            [arField]="path(i, 'nameAr')"
            [enField]="path(i, 'nameEn')"
            [ar]="c.nameAr"
            [en]="c.nameEn"
          />
          <div class="grid gap-4 sm:grid-cols-3">
            <clg-input
              labelKey="organizations.fields.mohLicenseNo"
              [field]="path(i, 'mohLicenseNo')"
              [formControl]="c.mohLicenseNo"
              [error]="c.mohLicenseNo | clgControlError"
            />
            <clg-input
              type="date"
              labelKey="organizations.fields.mohLicenseExpiry"
              [field]="path(i, 'mohLicenseExpiry')"
              [formControl]="c.mohLicenseExpiry"
              [error]="c.mohLicenseExpiry | clgControlError"
            />
            <clg-input
              labelKey="organizations.fields.etaBranchCode"
              dir="ltr"
              [field]="path(i, 'etaBranchCode')"
              [formControl]="c.etaBranchCode"
              [error]="c.etaBranchCode | clgControlError"
            />
            <clg-select
              labelKey="organizations.fields.governorate"
              placeholderKey="organizations.wizard.choose"
              [field]="path(i, 'governorateCode')"
              [options]="governorateOptions()"
              [formControl]="c.governorateCode"
              [error]="c.governorateCode | clgControlError"
            />
            <clg-input
              labelKey="organizations.fields.city"
              [field]="path(i, 'city')"
              [formControl]="c.city"
              [error]="c.city | clgControlError"
            />
            <clg-input
              labelKey="organizations.fields.address"
              [field]="path(i, 'address')"
              [formControl]="c.address"
              [error]="c.address | clgControlError"
            />
            <clg-phone-input
              kind="any"
              labelKey="organizations.fields.phone"
              [field]="path(i, 'phone')"
              [control]="c.phone"
            />
          </div>
          <fieldset class="flex flex-col gap-2">
            <legend class="mb-1 text-sm font-medium text-slate-700">
              {{ 'organizations.fields.centerSpecialties' | transloco }}
            </legend>
            @if (store.chosenSpecialties().length === 0) {
              <p class="text-sm text-slate-500">
                {{ 'organizations.wizard.centers.noSpecialties' | transloco }}
              </p>
            }
            <ul class="flex flex-wrap gap-2">
              @for (specialty of store.chosenSpecialties(); track specialty.key) {
                <li>
                  <label
                    class="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-1.5 text-sm"
                  >
                    <input
                      type="checkbox"
                      class="size-4 accent-teal-700"
                      data-testid="center-specialty"
                      [value]="specialty.key"
                      [checked]="store.centersValue()[i]?.specialties?.includes(specialty.key)"
                      (change)="toggle(center, i, specialty.key, $event)"
                    />
                    <span>{{ ar() ? specialty.nameAr : specialty.nameEn }}</span>
                  </label>
                </li>
              }
            </ul>
            @if (
              (c.specialties | clgControlError) ?? formErrors.errors()[path(i, 'specialties')];
              as message
            ) {
              <p class="text-xs text-red-700" data-testid="center-specialties-error">
                {{ message }}
              </p>
            }
          </fieldset>
        </article>
      }

      <div>
        <button type="button" clgButton data-testid="add-center" (click)="store.addCenter()">
          {{ 'organizations.wizard.centers.add' | transloco }}
        </button>
      </div>
      @if (store.centers | clgControlError; as message) {
        <p class="text-sm text-red-700" role="alert" data-testid="step-error">{{ message }}</p>
      }
    </div>
  `,
})
export class StepCenters {
  protected readonly store = inject(OrganizationWizardStore);
  protected readonly formErrors = inject(FormErrorsService);
  private readonly language = inject(LanguageService);

  protected readonly ar = computed(() => this.language.language() === 'ar');
  protected readonly governorateOptions = computed<ClgSelectOption[]>(() =>
    this.store.governorates().map((g) => ({
      value: g.code,
      label: this.ar() ? g.nameAr : g.nameEn,
    })),
  );

  /** Request path of a center field, as the server names it in field errors. */
  protected path(index: number, field: string): string {
    return `centers[${index}].${field}`;
  }

  protected toggle(center: CenterForm, index: number, key: string, event: Event): void {
    this.store.toggleCenterSpecialty(center, key, (event.target as HTMLInputElement).checked);
    this.formErrors.clear(this.path(index, 'specialties'));
  }

  /** Shows every error of the step; true when it may be left. */
  validate(): boolean {
    this.store.centers.markAllAsTouched();
    return this.store.centers.valid;
  }
}
