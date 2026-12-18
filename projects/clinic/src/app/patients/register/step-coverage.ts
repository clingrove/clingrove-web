import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgButton,
  ClgControlErrorPipe,
  ClgInput,
  ClgSectionCard,
  ClgSelect,
  ClgSelectOption,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { RegisterStore } from './register.store';

/**
 * Step 5 — Coverage: insurance or corporate coverage (optional; none = self-pay). The insurance
 * company is chosen from the org's active payers (GET …/reference/payers); its ID is sent.
 */
@Component({
  selector: 'app-step-coverage',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgButton,
    ClgControlErrorPipe,
    ClgInput,
    ClgSectionCard,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = store.coverage.controls;
    <clg-section-card titleKey="patients.register.steps.coverage">
      <form
        class="flex flex-col gap-4"
        novalidate
        autocomplete="off"
        [formGroup]="store.coverage"
        (submit)="$event.preventDefault()"
      >
        @if (f.coverages.length === 0) {
          <p class="py-2 text-center text-ink-600" data-testid="self-pay">
            {{ 'patients.register.coverage.selfPay' | transloco }}
          </p>
        }
        @for (coverage of f.coverages.controls; track coverage; let i = $index) {
          @let c = coverage.controls;
          @let path = 'coverages[' + i + '].';
          <section
            class="grid items-end gap-4 rounded-md border border-ink-200 p-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_1fr_auto]"
            data-testid="coverage"
          >
            <clg-select
              labelKey="patients.register.coverage.payer"
              placeholderKey="patients.register.choose"
              data-testid="payer"
              [field]="path + 'payerId'"
              [options]="payerOptions()"
              [formControl]="c.payerId"
              [error]="c.payerId | clgControlError"
            />
            <clg-input
              labelKey="patients.register.coverage.memberNo"
              dir="ltr"
              [field]="path + 'memberNo'"
              [formControl]="c.memberNo"
              [error]="c.memberNo | clgControlError"
            />
            <clg-input
              labelKey="patients.register.coverage.policyNo"
              dir="ltr"
              [field]="path + 'policyNo'"
              [formControl]="c.policyNo"
              [error]="c.policyNo | clgControlError"
            />
            <clg-input
              labelKey="patients.register.coverage.planName"
              [field]="path + 'planName'"
              [formControl]="c.planName"
              [error]="c.planName | clgControlError"
            />
            <clg-input
              type="date"
              labelKey="patients.register.coverage.validUntil"
              [field]="path + 'validUntil'"
              [formControl]="c.validUntil"
            />
            <button
              clgButton
              variant="danger-ghost"
              type="button"
              data-testid="remove-coverage"
              (click)="f.coverages.removeAt(i)"
            >
              <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  fill-rule="evenodd"
                  d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z"
                  clip-rule="evenodd"
                />
              </svg>
              {{ 'patients.register.remove' | transloco }}
            </button>
          </section>
        }
        @if (store.payers()?.length === 0) {
          <p class="text-ink-600" data-testid="no-payers">
            {{ 'patients.register.coverage.noPayers' | transloco }}
          </p>
        } @else if (store.payers() && f.coverages.length < 5) {
          <div>
            <button
              clgButton
              type="button"
              data-testid="add-coverage"
              (click)="store.addCoverage()"
            >
              <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z"
                />
              </svg>
              {{ 'patients.register.coverage.add' | transloco }}
            </button>
          </div>
        }
      </form>
    </clg-section-card>
  `,
})
export class StepCoverage {
  protected readonly store = inject(RegisterStore);
  private readonly language = inject(LanguageService);

  protected readonly payerOptions = computed<ClgSelectOption[]>(() => {
    const ar = this.language.language() === 'ar';
    return (this.store.payers() ?? []).map((p) => ({
      value: p.code,
      label: (ar ? p.nameAr : p.nameEn) || p.nameAr || p.nameEn,
    }));
  });

  constructor() {
    this.store.loadPayers();
  }

  validate(): boolean {
    return this.store.validate('coverage');
  }
}
