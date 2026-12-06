import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBilingualField,
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgSelect,
  ClgSelectOption,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { SUBSCRIPTION_PLANS } from '../organizations.models';
import { OrganizationWizardStore } from './organization-wizard.store';

/** Step 1: the organization's registry, address, contact and representative (LLD-TA-01 §5.1). */
@Component({
  selector: 'app-step-organization',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgBilingualField,
    ClgControlErrorPipe,
    ClgInput,
    ClgPhoneInput,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = form.controls;
    @let rep = f.representative.controls;
    <form class="flex flex-col gap-6" [formGroup]="form" (submit)="$event.preventDefault()">
      <section
        class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
      >
        <h3 class="text-lg leading-snug">
          {{ 'organizations.wizard.organization.legal' | transloco }}
        </h3>
        <clg-bilingual-field
          labelKey="organizations.fields.legalName"
          arField="organization.legalNameAr"
          enField="organization.legalNameEn"
          [ar]="f.legalNameAr"
          [en]="f.legalNameEn"
        />
        <div class="grid gap-4 sm:grid-cols-3">
          <clg-input
            labelKey="organizations.fields.commercialRegistrationNo"
            field="organization.commercialRegistrationNo"
            dir="ltr"
            inputmode="numeric"
            [formControl]="f.commercialRegistrationNo"
            [error]="f.commercialRegistrationNo | clgControlError"
          />
          <clg-input
            labelKey="organizations.fields.taxRegistrationNo"
            field="organization.taxRegistrationNo"
            dir="ltr"
            inputmode="numeric"
            [formControl]="f.taxRegistrationNo"
            [error]="f.taxRegistrationNo | clgControlError"
          />
          <clg-input
            labelKey="organizations.fields.etaActivityCode"
            field="organization.etaActivityCode"
            dir="ltr"
            inputmode="numeric"
            [formControl]="f.etaActivityCode"
            [error]="f.etaActivityCode | clgControlError"
          />
        </div>
      </section>

      <section
        class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
      >
        <h3 class="text-lg leading-snug">
          {{ 'organizations.wizard.organization.facilityLicense' | transloco }}
        </h3>
        <div class="grid gap-4 sm:grid-cols-3">
          <clg-input
            labelKey="organizations.fields.facilityLicenseType"
            field="organization.facilityLicenseType"
            [formControl]="f.facilityLicenseType"
            [error]="f.facilityLicenseType | clgControlError"
          />
          <clg-input
            labelKey="organizations.fields.facilityLicenseNo"
            field="organization.facilityLicenseNo"
            [formControl]="f.facilityLicenseNo"
            [error]="f.facilityLicenseNo | clgControlError"
          />
          <clg-input
            type="date"
            labelKey="organizations.fields.facilityLicenseExpiry"
            field="organization.facilityLicenseExpiry"
            [formControl]="f.facilityLicenseExpiry"
            [error]="f.facilityLicenseExpiry | clgControlError"
          />
        </div>
      </section>

      <section
        class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
      >
        <h3 class="text-lg leading-snug">
          {{ 'organizations.wizard.organization.address' | transloco }}
        </h3>
        <div class="grid gap-4 sm:grid-cols-3">
          <clg-select
            labelKey="organizations.fields.governorate"
            placeholderKey="organizations.wizard.choose"
            field="organization.governorateCode"
            [options]="governorateOptions()"
            [formControl]="f.governorateCode"
            [error]="f.governorateCode | clgControlError"
          />
          <clg-input
            labelKey="organizations.fields.city"
            field="organization.city"
            [formControl]="f.city"
            [error]="f.city | clgControlError"
          />
          <clg-input
            labelKey="organizations.fields.address"
            field="organization.address"
            [formControl]="f.address"
            [error]="f.address | clgControlError"
          />
          <clg-phone-input
            kind="any"
            labelKey="organizations.fields.phone"
            field="organization.phone"
            [control]="f.phone"
          />
          <clg-input
            type="email"
            dir="ltr"
            labelKey="organizations.fields.email"
            field="organization.email"
            [formControl]="f.email"
            [error]="f.email | clgControlError"
          />
        </div>
      </section>

      <section
        class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
      >
        <h3 class="text-lg leading-snug">
          {{ 'organizations.wizard.organization.representative' | transloco }}
        </h3>
        <clg-bilingual-field
          labelKey="organizations.fields.representativeName"
          arField="organization.representative.nameAr"
          enField="organization.representative.nameEn"
          [ar]="rep.nameAr"
          [en]="rep.nameEn"
        />
        <div class="grid gap-4 sm:grid-cols-3">
          <clg-input
            labelKey="organizations.fields.representativeTitle"
            field="organization.representative.title"
            [formControl]="rep.title"
            [error]="rep.title | clgControlError"
          />
          <clg-phone-input
            labelKey="organizations.fields.mobile"
            field="organization.representative.mobile"
            [control]="rep.mobile"
          />
          <clg-input
            type="email"
            dir="ltr"
            labelKey="organizations.fields.emailOptional"
            field="organization.representative.email"
            [formControl]="rep.email"
            [error]="rep.email | clgControlError"
          />
        </div>
      </section>

      <section
        class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
      >
        <h3 class="text-lg leading-snug">
          {{ 'organizations.wizard.organization.subscription' | transloco }}
        </h3>
        <div class="grid gap-4 sm:grid-cols-3">
          <clg-select
            labelKey="organizations.fields.subscriptionPlan"
            field="organization.subscriptionPlan"
            [options]="planOptions"
            [formControl]="f.subscriptionPlan"
          />
          <clg-select
            labelKey="organizations.fields.defaultLocale"
            field="organization.defaultLocale"
            [options]="localeOptions"
            [formControl]="f.defaultLocale"
          />
        </div>
      </section>
    </form>
  `,
})
export class StepOrganization {
  private readonly store = inject(OrganizationWizardStore);
  private readonly language = inject(LanguageService);

  protected readonly form = this.store.organization;
  protected readonly planOptions: ClgSelectOption[] = SUBSCRIPTION_PLANS.map((plan) => ({
    value: plan,
    labelKey: `organizations.plan.${plan}`,
  }));
  protected readonly localeOptions: ClgSelectOption[] = [
    { value: 'ar', label: 'العربية' },
    { value: 'en', label: 'English' },
  ];
  protected readonly governorateOptions = computed<ClgSelectOption[]>(() => {
    const ar = this.language.language() === 'ar';
    return this.store
      .governorates()
      .map((g) => ({ value: g.code, label: ar ? g.nameAr : g.nameEn }));
  });

  /** Shows every error of the step; true when it may be left. */
  validate(): boolean {
    this.form.markAllAsTouched();
    return this.form.valid;
  }
}
