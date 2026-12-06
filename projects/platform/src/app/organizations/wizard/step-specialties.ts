import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBilingualField,
  ClgButton,
  ClgControlErrorPipe,
  FormErrorsService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { OrganizationWizardStore } from './organization-wizard.store';

/** Step 2: specialties from the global catalog plus custom ones (LLD-TA-01 §5.2). */
@Component({
  selector: 'app-step-specialties',
  imports: [ReactiveFormsModule, TranslocoPipe, ClgBilingualField, ClgButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-6">
      <section
        class="flex flex-col gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
      >
        <h3 class="text-lg leading-snug">
          {{ 'organizations.wizard.specialties.catalog' | transloco }}
        </h3>
        <ul class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          @for (item of catalog(); track item.code) {
            <li>
              <label
                class="flex items-center gap-2 rounded-md border border-ink-200 px-3 py-2 bg-surface hover:bg-forest-50 has-checked:border-forest-300 has-checked:bg-forest-50"
              >
                <input
                  type="checkbox"
                  class="size-4 accent-forest-700"
                  data-testid="catalog-specialty"
                  [value]="item.code"
                  [checked]="selected().has(item.code)"
                  (change)="toggle(item.code, $event)"
                />
                <span>{{ ar() ? item.nameAr : item.nameEn }}</span>
              </label>
            </li>
          }
        </ul>
      </section>

      <section
        class="flex flex-col gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
      >
        <h3 class="text-lg leading-snug">
          {{ 'organizations.wizard.specialties.custom' | transloco }}
        </h3>
        @if (store.customSpecialties().length) {
          <ul class="flex flex-col gap-2">
            @for (item of store.customSpecialties(); track item.nameEn; let i = $index) {
              <li
                class="flex items-center gap-3 rounded-md border border-ink-200 px-3 py-2"
                data-testid="custom-specialty"
              >
                <span class="flex-1"
                  >{{ item.nameAr }} · <span lang="en">{{ item.nameEn }}</span></span
                >
                <button
                  type="button"
                  class="text-sm font-medium text-danger-700 hover:underline"
                  (click)="store.removeCustomSpecialty(i)"
                >
                  {{ 'organizations.wizard.remove' | transloco }}
                </button>
              </li>
            }
          </ul>
        }
        <div
          class="flex flex-col gap-3 rounded-md border border-dashed border-ink-300 bg-ink-50 p-4"
        >
          <clg-bilingual-field
            labelKey="organizations.wizard.specialties.customName"
            [ar]="store.newCustomSpecialty.controls.nameAr"
            [en]="store.newCustomSpecialty.controls.nameEn"
          />
          <div>
            <button type="button" clgButton data-testid="add-custom" (click)="addCustom()">
              {{ 'organizations.wizard.specialties.addCustom' | transloco }}
            </button>
          </div>
        </div>
      </section>

      @if (stepError(); as message) {
        <p class="text-sm text-danger-700" role="alert" data-testid="step-error">{{ message }}</p>
      }
      @for (message of serverErrors(); track $index) {
        <p class="text-sm text-danger-700" role="alert" data-testid="server-error">{{ message }}</p>
      }
    </div>
  `,
})
export class StepSpecialties {
  protected readonly store = inject(OrganizationWizardStore);
  private readonly language = inject(LanguageService);
  private readonly formErrors = inject(FormErrorsService);
  private readonly errorPipe = new ClgControlErrorPipe();

  protected readonly ar = computed(() => this.language.language() === 'ar');
  protected readonly catalog = computed(() =>
    [...this.store.catalog()].sort((a, b) => a.sortOrder - b.sortOrder),
  );
  protected readonly selected = computed(
    () => new Set(this.store.chosenSpecialties().map((s) => s.catalogCode)),
  );
  /** Server errors for `specialties[i]…` (e.g. a duplicate name). */
  protected readonly serverErrors = computed(() =>
    Object.entries(this.formErrors.errors())
      .filter(([field]) => field.startsWith('specialties'))
      .map(([, message]) => message),
  );

  protected stepError(): string | null {
    return this.errorPipe.transform(this.store.specialties);
  }

  protected toggle(code: string, event: Event): void {
    this.store.toggleCatalogSpecialty(code, (event.target as HTMLInputElement).checked);
    this.clearServerErrors();
  }

  protected addCustom(): void {
    if (this.store.addCustomSpecialty()) {
      this.clearServerErrors();
    }
  }

  /** Shows every error of the step; true when it may be left. */
  validate(): boolean {
    this.store.specialties.markAllAsTouched();
    return this.store.specialties.valid;
  }

  private clearServerErrors(): void {
    for (const field of Object.keys(this.formErrors.errors())) {
      if (field.startsWith('specialties')) {
        this.formErrors.clear(field);
      }
    }
  }
}
