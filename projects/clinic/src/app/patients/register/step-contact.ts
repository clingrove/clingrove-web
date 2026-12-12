import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgButton,
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgSelect,
  ClgSelectOption,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { GOVERNORATES } from './reference';
import { RegisterStore } from './register.store';
import { ScanMark } from './scan-mark';

/** Step 3 — Contact: mobile, residence, emergency contacts (at least one for an adult). */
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
      <section
        class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
      >
        <div class="grid gap-4 sm:grid-cols-2">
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
      </section>

      <section
        class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
        data-testid="emergency-contacts"
      >
        <h3 class="text-lg leading-snug">
          {{ 'patients.register.contact.emergency' | transloco }}
          @if (store.isMinor()) {
            <span class="text-sm text-ink-600">
              ({{ 'patients.register.optional' | transloco }})
            </span>
          }
        </h3>
        @for (contact of f.emergencyContacts.controls; track contact; let i = $index) {
          <div
            class="grid items-end gap-4 sm:grid-cols-[1fr_1fr_1fr_auto]"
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
              variant="ghost"
              type="button"
              data-testid="remove-contact"
              (click)="f.emergencyContacts.removeAt(i)"
            >
              {{ 'patients.register.remove' | transloco }}
            </button>
          </div>
        }
        @if (f.emergencyContacts | clgControlError; as message) {
          <p class="text-sm text-danger-700" role="alert" data-testid="contacts-error">
            {{ message }}
          </p>
        }
        @if (f.emergencyContacts.length < 5) {
          <div>
            <button clgButton type="button" data-testid="add-contact" (click)="add()">
              {{ 'patients.register.contact.add' | transloco }}
            </button>
          </div>
        }
      </section>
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
