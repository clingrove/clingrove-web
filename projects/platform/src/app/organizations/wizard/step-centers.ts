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
      @if (store.centers | clgControlError; as message) {
        <p
          class="flex items-start gap-2 rounded-md border border-danger-100 bg-danger-50 px-3 py-2 text-sm text-danger-700"
          role="alert"
          data-testid="step-error"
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

      @for (center of store.centers.controls; track center.controls.ref.value; let i = $index) {
        @let c = center.controls;
        <article
          class="rounded-lg border border-ink-200 bg-surface shadow-sm"
          data-testid="center-card"
        >
          <header
            class="flex min-h-12 items-center gap-3 rounded-t-lg border-b border-ink-200 bg-ink-50 px-4 py-1.5 md:px-6"
          >
            <h3 class="flex-1 text-base leading-snug">
              {{ 'organizations.wizard.centers.card' | transloco: { n: i + 1 } }}
            </h3>
            @if (store.centers.length > 1) {
              <button
                type="button"
                clgButton
                variant="danger-ghost"
                data-testid="remove-center"
                (click)="store.removeCenter(i)"
              >
                {{ 'organizations.wizard.remove' | transloco }}
              </button>
            }
          </header>
          <div class="flex flex-col gap-4 p-4 md:p-6">
            <div class="grid gap-4 lg:grid-cols-3">
              <clg-bilingual-field
                class="lg:col-span-2 xl:col-span-3"
                labelKey="organizations.fields.centerName"
                [arField]="path(i, 'nameAr')"
                [enField]="path(i, 'nameEn')"
                [ar]="c.nameAr"
                [en]="c.nameEn"
              />
            </div>
            <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
              <clg-phone-input
                kind="any"
                labelKey="organizations.fields.phone"
                [field]="path(i, 'phone')"
                [control]="c.phone"
              />
              <clg-input
                class="md:col-span-2"
                labelKey="organizations.fields.address"
                [field]="path(i, 'address')"
                [formControl]="c.address"
                [error]="c.address | clgControlError"
              />
            </div>
            <fieldset class="flex flex-col gap-2">
              <legend class="mb-1 flex items-center gap-2 text-sm font-medium text-ink-700">
                {{ 'organizations.fields.centerSpecialties' | transloco }}
                @if (store.centersValue()[i]?.specialties?.length; as count) {
                  <span
                    class="rounded-full bg-forest-50 px-2 py-0.5 text-xs font-semibold text-forest-700"
                    aria-hidden="true"
                    >{{ count }}</span
                  >
                }
              </legend>
              @if (store.chosenSpecialties().length === 0) {
                <p class="text-sm text-ink-600">
                  {{ 'organizations.wizard.centers.noSpecialties' | transloco }}
                </p>
              }
              <ul class="flex flex-wrap gap-2">
                @for (specialty of store.chosenSpecialties(); track specialty.key) {
                  <li>
                    <label
                      class="flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-ink-200 bg-surface px-3 py-1.5 text-sm text-ink-800 transition-colors hover:border-forest-300 hover:bg-forest-50 has-checked:border-forest-700 has-checked:bg-forest-50 has-checked:text-forest-800 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700"
                    >
                      <input
                        type="checkbox"
                        class="size-4 shrink-0 accent-forest-700 focus-visible:outline-none"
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
                <p
                  class="flex items-start gap-1.5 text-sm text-danger-700"
                  data-testid="center-specialties-error"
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
        </article>
      }

      <button
        type="button"
        class="flex min-h-14 w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-ink-300 text-sm font-semibold text-forest-700 transition-colors hover:border-forest-400 hover:bg-forest-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700"
        data-testid="add-center"
        (click)="store.addCenter()"
      >
        <span class="text-lg leading-none" aria-hidden="true">+</span>
        {{ 'organizations.wizard.centers.add' | transloco }}
      </button>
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
