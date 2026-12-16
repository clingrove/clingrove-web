import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ClgControlErrorPipe, ClgSectionCard } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { RegisterStore } from './register.store';

/**
 * Step 6 — Consent (LLD-PAT-01 §6.4): DATA_PROCESSING is required, given by the patient or, for a
 * minor, the primary guardian; ID_IMAGE_STORAGE is optional and asked only at the desk. The
 * texts are version 1 of patient-service consent_text (legal review pending, D-10).
 */
@Component({
  selector: 'app-step-consent',
  imports: [ReactiveFormsModule, TranslocoPipe, ClgControlErrorPipe, ClgSectionCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = store.consent.controls;
    <clg-section-card titleKey="patients.register.steps.consent">
      <form
        class="flex flex-col gap-3"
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
        <label
          class="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-ink-200 px-4 py-3 text-ink-900 transition-colors hover:bg-ink-50 has-checked:border-forest-300 has-checked:bg-forest-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700"
        >
          <input
            type="checkbox"
            name="consents"
            class="mt-0.5 size-5 shrink-0 accent-forest-700 focus-visible:outline-none"
            data-testid="consent-data"
            [formControl]="f.dataProcessing"
          />
          <span>{{ 'patients.register.consent.dataProcessing' | transloco }}</span>
        </label>
        @if (f.dataProcessing | clgControlError) {
          <p
            class="flex items-start gap-1.5 text-sm text-danger-700"
            role="alert"
            data-testid="consent-error"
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
            <span>{{ 'errors.patient.consent-required' | transloco }}</span>
          </p>
        }
        <label
          class="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-ink-200 px-4 py-3 text-ink-900 transition-colors hover:bg-ink-50 has-checked:border-forest-300 has-checked:bg-forest-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700"
        >
          <input
            type="checkbox"
            class="mt-0.5 size-5 shrink-0 accent-forest-700 focus-visible:outline-none"
            data-testid="consent-image"
            [formControl]="f.idImageStorage"
          />
          <span>
            {{ 'patients.register.consent.idImageStorage' | transloco }}
            <span class="text-ink-600">({{ 'patients.register.optional' | transloco }})</span>
          </span>
        </label>
      </form>
    </clg-section-card>
  `,
})
export class StepConsent {
  protected readonly store = inject(RegisterStore);

  validate(): boolean {
    return this.store.validate('consent');
  }
}
