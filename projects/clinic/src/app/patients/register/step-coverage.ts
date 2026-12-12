import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ClgButton, ClgControlErrorPipe, ClgInput } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { RegisterStore } from './register.store';

/**
 * Step 5 — Coverage: insurance or corporate coverage (optional; none = self-pay) and a referral
 * note. The payer is entered by its id until the payers reference list reaches the clinic app.
 */
@Component({
  selector: 'app-step-coverage',
  imports: [ReactiveFormsModule, TranslocoPipe, ClgButton, ClgControlErrorPipe, ClgInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = store.coverage.controls;
    <form
      class="flex flex-col gap-4"
      novalidate
      autocomplete="off"
      [formGroup]="store.coverage"
      (submit)="$event.preventDefault()"
    >
      @if (f.coverages.length === 0) {
        <p class="text-sm text-ink-600" data-testid="self-pay">
          {{ 'patients.register.coverage.selfPay' | transloco }}
        </p>
      }
      @for (coverage of f.coverages.controls; track coverage; let i = $index) {
        @let c = coverage.controls;
        @let path = 'coverages[' + i + '].';
        <section
          class="grid gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm sm:grid-cols-2 md:p-6"
          data-testid="coverage"
        >
          <clg-input
            labelKey="patients.register.coverage.payerId"
            dir="ltr"
            [field]="path + 'payerId'"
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
          <div class="flex items-end">
            <button
              clgButton
              variant="ghost"
              type="button"
              data-testid="remove-coverage"
              (click)="f.coverages.removeAt(i)"
            >
              {{ 'patients.register.remove' | transloco }}
            </button>
          </div>
        </section>
      }
      @if (f.coverages.length < 5) {
        <div>
          <button clgButton type="button" data-testid="add-coverage" (click)="store.addCoverage()">
            {{ 'patients.register.coverage.add' | transloco }}
          </button>
        </div>
      }
      <clg-input
        labelKey="patients.register.coverage.referralNote"
        field="referralNote"
        [formControl]="f.referralNote"
        [error]="f.referralNote | clgControlError"
      />
    </form>
  `,
})
export class StepCoverage {
  protected readonly store = inject(RegisterStore);

  validate(): boolean {
    return this.store.validate('coverage');
  }
}
