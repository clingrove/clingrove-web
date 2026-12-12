import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ClgControlErrorPipe } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { RegisterStore } from './register.store';

/**
 * Step 6 — Consent (LLD-PAT-01 §6.4): DATA_PROCESSING is required, given by the patient or, for a
 * minor, the primary guardian; ID_IMAGE_STORAGE is optional and asked only at the desk. The
 * texts are version 1 of patient-service consent_text (legal review pending, D-10).
 */
@Component({
  selector: 'app-step-consent',
  imports: [ReactiveFormsModule, TranslocoPipe, ClgControlErrorPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = store.consent.controls;
    <form
      class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
      novalidate
      [formGroup]="store.consent"
      (submit)="$event.preventDefault()"
    >
      <p class="text-sm font-medium text-ink-700" data-testid="given-by">
        {{
          (store.isMinor()
            ? 'patients.register.consent.byGuardian'
            : 'patients.register.consent.byPatient'
          ) | transloco
        }}
      </p>
      <label class="flex items-start gap-3 text-sm text-ink-900">
        <input
          type="checkbox"
          name="consents"
          class="mt-1 size-4 accent-forest-700"
          data-testid="consent-data"
          [formControl]="f.dataProcessing"
        />
        <span>{{ 'patients.register.consent.dataProcessing' | transloco }}</span>
      </label>
      @if (f.dataProcessing | clgControlError) {
        <p class="text-sm text-danger-700" role="alert" data-testid="consent-error">
          {{ 'errors.patient.consent-required' | transloco }}
        </p>
      }
      <label class="flex items-start gap-3 text-sm text-ink-900">
        <input
          type="checkbox"
          class="mt-1 size-4 accent-forest-700"
          data-testid="consent-image"
          [formControl]="f.idImageStorage"
        />
        <span>
          {{ 'patients.register.consent.idImageStorage' | transloco }}
          <span class="text-ink-600">({{ 'patients.register.optional' | transloco }})</span>
        </span>
      </label>
    </form>
  `,
})
export class StepConsent {
  protected readonly store = inject(RegisterStore);

  validate(): boolean {
    return this.store.validate('consent');
  }
}
