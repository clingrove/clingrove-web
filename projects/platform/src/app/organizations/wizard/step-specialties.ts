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
    <div class="flex flex-col gap-4">
      @if (stepError(); as message) {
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
      @for (message of serverErrors(); track $index) {
        <p
          class="flex items-start gap-2 rounded-md border border-danger-100 bg-danger-50 px-3 py-2 text-sm text-danger-700"
          role="alert"
          data-testid="server-error"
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

      <div class="flex flex-col gap-4">
        <section class="rounded-lg border border-ink-200 bg-surface shadow-sm">
          <header
            class="flex min-h-12 flex-wrap items-center gap-2 rounded-t-lg border-b border-ink-200 bg-ink-50 px-4 py-2.5 md:px-6"
          >
            <h3 class="text-base leading-snug">
              {{ 'organizations.wizard.specialties.catalog' | transloco }}
            </h3>
            @if (selected().size) {
              <span
                class="rounded-full bg-forest-50 px-2.5 py-0.5 text-xs font-semibold text-forest-700"
                aria-hidden="true"
                >{{ selected().size }}</span
              >
            }
          </header>
          <div class="flex flex-col gap-4 p-4 md:p-6">
            <ul class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              @for (item of catalog(); track item.code) {
                <li>
                  <label
                    class="flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-ink-200 bg-surface px-3 py-1.5 text-sm text-ink-800 transition-colors hover:border-forest-300 hover:bg-forest-50 has-checked:border-forest-700 has-checked:bg-forest-50 has-checked:text-forest-800 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700"
                  >
                    <input
                      type="checkbox"
                      class="size-4 shrink-0 accent-forest-700 focus-visible:outline-none"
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
          </div>
        </section>

        <section class="rounded-lg border border-ink-200 bg-surface shadow-sm">
          <header
            class="flex min-h-12 flex-wrap items-center gap-2 rounded-t-lg border-b border-ink-200 bg-ink-50 px-4 py-2.5 md:px-6"
          >
            <h3 class="text-base leading-snug">
              {{ 'organizations.wizard.specialties.custom' | transloco }}
            </h3>
          </header>
          <div class="flex flex-col gap-4 p-4 md:p-6">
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
          </div>
        </section>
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
