import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBilingualField,
  ClgButton,
  ClgCheckChip,
  ClgControlErrorPipe,
  ClgSectionCard,
  FormErrorsService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { OrganizationWizardStore } from './organization-wizard.store';

/** Step 2: specialties from the global catalog plus custom ones (LLD-TA-01 §5.2). */
@Component({
  selector: 'app-step-specialties',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgBilingualField,
    ClgButton,
    ClgAlert,
    ClgCheckChip,
    ClgSectionCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-4">
      @if (stepError(); as message) {
        <clg-alert data-testid="step-error">{{ message }}</clg-alert>
      }
      @for (message of serverErrors(); track $index) {
        <clg-alert data-testid="server-error">{{ message }}</clg-alert>
      }

      <div class="flex flex-col gap-4">
        <clg-section-card
          titleKey="organizations.wizard.specialties.catalog"
          [count]="selected().size"
        >
          <ul class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            @for (item of catalog(); track item.code) {
              <li>
                <label clgCheckChip>
                  <input
                    type="checkbox"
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
        </clg-section-card>

        <clg-section-card titleKey="organizations.wizard.specialties.custom">
          <div class="flex min-w-0 flex-col gap-3">
            @if (store.customSpecialties().length) {
              <ul class="flex flex-col gap-2">
                @for (item of store.customSpecialties(); track item.nameEn; let i = $index) {
                  <li
                    class="flex items-center gap-3 rounded-md border border-ink-200 py-1 ps-3 pe-1"
                    data-testid="custom-specialty"
                  >
                    <span class="flex min-w-0 flex-1 flex-col">
                      <span class="font-medium text-ink-900">{{ item.nameAr }}</span>
                      <span class="text-sm text-ink-600" lang="en">{{ item.nameEn }}</span>
                    </span>
                    <button
                      type="button"
                      clgButton
                      variant="danger-ghost"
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
          </div>
        </clg-section-card>
      </div>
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
