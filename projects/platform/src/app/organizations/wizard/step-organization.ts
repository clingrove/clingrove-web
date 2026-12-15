import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBilingualField,
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgSectionCard,
  ClgSelect,
  ClgSelectOption,
} from '@clingrove/ui';

import { SUBSCRIPTION_PLANS } from '../organizations.models';
import { OrganizationWizardStore } from './organization-wizard.store';

/** Step 1: the organization's registry, address, contact and representative (LLD-TA-01 §5.1). */
@Component({
  selector: 'app-step-organization',
  imports: [
    ReactiveFormsModule,
    ClgBilingualField,
    ClgControlErrorPipe,
    ClgInput,
    ClgPhoneInput,
    ClgSelect,
    ClgSectionCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = form.controls;
    @let rep = f.representative.controls;
    <form class="flex flex-col gap-4" [formGroup]="form" (submit)="$event.preventDefault()">
      <clg-section-card titleKey="organizations.wizard.organization.legal">
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <clg-bilingual-field
            class="md:col-span-2"
            labelKey="organizations.fields.legalName"
            arField="organization.legalNameAr"
            enField="organization.legalNameEn"
            [ar]="f.legalNameAr"
            [en]="f.legalNameEn"
          />
        </div>
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
      </clg-section-card>

      <clg-section-card titleKey="organizations.wizard.organization.facilityLicense">
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
      </clg-section-card>

      <clg-section-card titleKey="organizations.wizard.organization.address">
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 lg:grid-flow-dense">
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
            class="md:col-span-2"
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
            class="xl:col-span-2"
            type="email"
            dir="ltr"
            labelKey="organizations.fields.email"
            field="organization.email"
            [formControl]="f.email"
            [error]="f.email | clgControlError"
          />
        </div>
      </clg-section-card>

      <clg-section-card titleKey="organizations.wizard.organization.representative">
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <clg-bilingual-field
            class="md:col-span-2"
            labelKey="organizations.fields.representativeName"
            arField="organization.representative.nameAr"
            enField="organization.representative.nameEn"
            [ar]="rep.nameAr"
            [en]="rep.nameEn"
          />
        </div>
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
            class="xl:col-span-2"
            type="email"
            dir="ltr"
            labelKey="organizations.fields.emailOptional"
            field="organization.representative.email"
            [formControl]="rep.email"
            [error]="rep.email | clgControlError"
          />
        </div>
      </clg-section-card>

      <clg-section-card titleKey="organizations.wizard.organization.subscription">
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
      </clg-section-card>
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
