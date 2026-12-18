import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgButton,
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgSectionCard,
  ClgSelect,
  ClgSelectOption,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { GOVERNORATES } from './reference';
import { RegisterStore } from './register.store';
import { ScanMark } from './scan-mark';

/**
 * Step 3 — Contact: mobile, residence, emergency contacts. Emergency contacts are optional; a
 * contact with any field filled needs its name, relationship and mobile (LLD-PAT-01 §4.4).
 */
@Component({
  selector: 'app-step-contact',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgButton,
    ClgControlErrorPipe,
    ClgInput,
    ClgPhoneInput,
    ClgSelect,
    ScanMark,
    ClgSectionCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = store.contact.controls;
    <form
      class="flex flex-col gap-6"
      novalidate
      autocomplete="off"
      [formGroup]="store.contact"
      (submit)="$event.preventDefault()"
    >
      <clg-section-card titleKey="patients.register.steps.contact">
        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <clg-phone-input labelKey="patients.fields.mobile" field="mobile" [control]="f.mobile" />
          <clg-select
            labelKey="patients.register.contact.governorate"
            placeholderKey="patients.register.choose"
            field="address.governorateCode"
            [options]="governorateOptions()"
            [formControl]="f.governorateCode"
            [error]="f.governorateCode | clgControlError"
          />
          <clg-input
            labelKey="patients.register.contact.city"
            field="address.city"
            [formControl]="f.city"
            [error]="f.city | clgControlError"
          />
          <clg-input
            appScanMark="address"
            labelKey="patients.register.contact.address"
            field="address.address"
            [formControl]="f.address"
            [error]="f.address | clgControlError"
          />
        </div>
      </clg-section-card>

      <clg-section-card
        titleKey="patients.register.contact.emergency"
        data-testid="emergency-contacts"
        [count]="f.emergencyContacts.length"
      >
        <p class="text-sm text-ink-600" data-testid="contacts-optional">
          ({{ 'patients.register.optional' | transloco }})
        </p>
        <div class="flex flex-col divide-y divide-ink-100 empty:hidden">
          @for (contact of f.emergencyContacts.controls; track contact; let i = $index) {
            <div
              class="grid items-end gap-4 py-4 first:pt-0 last:pb-0 md:grid-cols-[1fr_1fr_1fr_auto]"
              data-testid="contact-row"
            >
              <clg-input
                labelKey="patients.register.contact.name"
                [field]="'emergencyContacts[' + i + '].name'"
                [formControl]="contact.controls.name"
                [error]="contact.controls.name | clgControlError"
              />
              <clg-input
                labelKey="patients.register.contact.relationship"
                [field]="'emergencyContacts[' + i + '].relationship'"
                [formControl]="contact.controls.relationship"
                [error]="contact.controls.relationship | clgControlError"
              />
              <clg-phone-input
                labelKey="patients.fields.mobile"
                [field]="'emergencyContacts[' + i + '].mobile'"
                [control]="contact.controls.mobile"
              />
              <button
                clgButton
                variant="danger-ghost"
                type="button"
                data-testid="remove-contact"
                (click)="f.emergencyContacts.removeAt(i)"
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
            </div>
          }
        </div>
        @if (f.emergencyContacts | clgControlError; as message) {
          <p
            class="flex items-start gap-1.5 text-sm text-danger-700"
            role="alert"
            data-testid="contacts-error"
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
        @if (f.emergencyContacts.length < 5) {
          <div>
            <button clgButton type="button" data-testid="add-contact" (click)="add()">
              <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z"
                />
              </svg>
              {{ 'patients.register.contact.add' | transloco }}
            </button>
          </div>
        }
      </clg-section-card>
    </form>
  `,
})
export class StepContact {
  protected readonly store = inject(RegisterStore);
  private readonly language = inject(LanguageService);

  protected readonly governorateOptions = computed<ClgSelectOption[]>(() => {
    const ar = this.language.language() === 'ar';
    return GOVERNORATES.map((g) => ({ value: g.code, label: ar ? g.nameAr : g.nameEn }));
  });

  protected add(): void {
    this.store.addEmergencyContact();
  }

  validate(): boolean {
    return this.store.validate('contact');
  }
}
