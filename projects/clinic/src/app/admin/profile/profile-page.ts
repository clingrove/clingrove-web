import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBilingualField,
  ClgBadge,
  ClgButton,
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgProgressBar,
  ClgSelect,
  ClgPageHeader,
  ClgSelectOption,
  ToastService,
  egyptianMobileValidator,
  egyptianPhoneValidator,
  toNationalPhone,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { forkJoin } from 'rxjs';

import { AdminOrganizationApi, AdminReferenceApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import { GovernorateItem, Locale, OrganizationProfile, OrganizationUpdate } from '../admin.models';
import { localName, nationalPhone } from '../format';
import {
  etaActivityCodeValidator,
  notInPastValidator,
  orNull,
  taxRegistrationValidator,
} from '../validators';

function text(validators: ValidatorFn[] = []) {
  return new FormControl('', { nonNullable: true, validators });
}

const required = (max: number) => [Validators.required, Validators.maxLength(max)];

/** Org Admin: the organization profile (LLD-TA-01 §5.1, UC-4). */
@Component({
  selector: 'app-profile-page',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgBadge,
    ClgBilingualField,
    ClgButton,
    ClgControlErrorPipe,
    ClgInput,
    ClgPhoneInput,
    ClgProgressBar,
    ClgSelect,
    ClgPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-4xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.profile.title" />
      @if (loading()) {
        <clg-progress-bar />
      }
      @if (profile(); as p) {
        <dl
          class="grid gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm sm:grid-cols-3"
          data-testid="read-only"
        >
          <div>
            <dt class="text-xs font-medium text-ink-600">
              {{ 'admin.fields.commercialRegistrationNo' | transloco }}
            </dt>
            <dd class="font-medium" dir="ltr">{{ p.commercialRegistrationNo }}</dd>
          </div>
          <div>
            <dt class="text-xs font-medium text-ink-600">
              {{ 'admin.fields.subscriptionPlan' | transloco }}
            </dt>
            <dd class="font-medium">{{ 'admin.plan.' + p.subscriptionPlan | transloco }}</dd>
          </div>
          <div>
            <dt class="text-xs font-medium text-ink-600">
              {{ 'admin.fields.status' | transloco }}
            </dt>
            <dd>
              <clg-badge [tone]="p.status === 'ACTIVE' ? 'success' : 'danger'">
                {{ 'admin.orgStatus.' + p.status | transloco }}
              </clg-badge>
            </dd>
          </div>
        </dl>

        <form
          class="flex flex-col gap-6 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
          [formGroup]="form"
          (ngSubmit)="save()"
          novalidate
        >
          @let f = form.controls;
          <clg-bilingual-field
            labelKey="admin.fields.legalName"
            arField="legalNameAr"
            enField="legalNameEn"
            [ar]="f.legalNameAr"
            [en]="f.legalNameEn"
          />
          <div class="grid gap-4 sm:grid-cols-3">
            <clg-input
              labelKey="admin.fields.taxRegistrationNo"
              field="taxRegistrationNo"
              dir="ltr"
              inputmode="numeric"
              formControlName="taxRegistrationNo"
              [error]="f.taxRegistrationNo | clgControlError"
            />
            <clg-input
              labelKey="admin.fields.etaActivityCode"
              field="etaActivityCode"
              dir="ltr"
              inputmode="numeric"
              formControlName="etaActivityCode"
              [error]="f.etaActivityCode | clgControlError"
            />
            <clg-select
              labelKey="admin.fields.defaultLocale"
              field="defaultLocale"
              [options]="localeOptions"
              formControlName="defaultLocale"
            />
            <clg-input
              labelKey="admin.fields.facilityLicenseType"
              field="facilityLicenseType"
              formControlName="facilityLicenseType"
              [error]="f.facilityLicenseType | clgControlError"
            />
            <clg-input
              labelKey="admin.fields.facilityLicenseNo"
              field="facilityLicenseNo"
              dir="ltr"
              formControlName="facilityLicenseNo"
              [error]="f.facilityLicenseNo | clgControlError"
            />
            <clg-input
              type="date"
              labelKey="admin.fields.facilityLicenseExpiry"
              field="facilityLicenseExpiry"
              formControlName="facilityLicenseExpiry"
              [error]="f.facilityLicenseExpiry | clgControlError"
            />
            <clg-select
              labelKey="admin.fields.governorate"
              placeholderKey="admin.choose"
              field="governorateCode"
              [options]="governorateOptions()"
              formControlName="governorateCode"
              [error]="f.governorateCode | clgControlError"
            />
            <clg-input
              labelKey="admin.fields.city"
              field="city"
              formControlName="city"
              [error]="f.city | clgControlError"
            />
            <clg-input
              labelKey="admin.fields.address"
              field="address"
              formControlName="address"
              [error]="f.address | clgControlError"
            />
            <clg-phone-input
              kind="any"
              labelKey="admin.fields.phone"
              field="phone"
              [control]="f.phone"
            />
            <clg-input
              type="email"
              dir="ltr"
              labelKey="admin.fields.email"
              field="email"
              formControlName="email"
              [error]="f.email | clgControlError"
            />
          </div>

          <fieldset class="flex flex-col gap-4" [formGroup]="f.representative">
            @let r = f.representative.controls;
            <legend class="mb-1">
              <h3 class="text-lg">{{ 'admin.profile.representative' | transloco }}</h3>
            </legend>
            <clg-bilingual-field
              labelKey="admin.fields.representativeName"
              arField="representative.nameAr"
              enField="representative.nameEn"
              [ar]="r.nameAr"
              [en]="r.nameEn"
            />
            <div class="grid gap-4 sm:grid-cols-3">
              <clg-input
                labelKey="admin.fields.representativeTitle"
                field="representative.title"
                formControlName="title"
                [error]="r.title | clgControlError"
              />
              <clg-phone-input
                labelKey="admin.fields.mobile"
                field="representative.mobile"
                [control]="r.mobile"
              />
              <clg-input
                type="email"
                dir="ltr"
                labelKey="admin.fields.emailOptional"
                field="representative.email"
                formControlName="email"
                [error]="r.email | clgControlError"
              />
            </div>
          </fieldset>

          <div class="flex items-center gap-3 border-t border-ink-200 pt-4">
            <button
              clgButton
              variant="primary"
              type="submit"
              data-testid="save"
              [disabled]="saving()"
            >
              {{ 'admin.actions.save' | transloco }}
            </button>
          </div>
        </form>
      }
    </section>
  `,
})
export class ProfilePage {
  private readonly api = inject(AdminOrganizationApi);
  private readonly reference = inject(AdminReferenceApi);
  private readonly errors = inject(AdminErrors);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly profile = signal<OrganizationProfile | null>(null);
  private readonly governorates = signal<GovernorateItem[]>([]);
  private etag = '';

  protected readonly localeOptions: ClgSelectOption[] = [
    { value: 'ar', label: 'العربية' },
    { value: 'en', label: 'English' },
  ];
  protected readonly governorateOptions = computed<ClgSelectOption[]>(() =>
    this.governorates().map((g) => ({
      value: g.code,
      label: localName(g, this.language.language()),
    })),
  );

  readonly form = new FormGroup({
    legalNameAr: text(required(200)),
    legalNameEn: text(required(200)),
    taxRegistrationNo: text([Validators.required, taxRegistrationValidator]),
    etaActivityCode: text([etaActivityCodeValidator]),
    facilityLicenseType: text([Validators.maxLength(100)]),
    facilityLicenseNo: text([Validators.maxLength(50)]),
    facilityLicenseExpiry: text([
      notInPastValidator(() => this.profile()?.facilityLicenseExpiry ?? null),
    ]),
    governorateCode: text([Validators.required]),
    city: text(required(100)),
    address: text(required(300)),
    phone: text([Validators.required, egyptianPhoneValidator]),
    email: text([Validators.required, Validators.email, Validators.maxLength(254)]),
    defaultLocale: text([Validators.required]),
    representative: new FormGroup({
      nameAr: text(required(150)),
      nameEn: text(required(150)),
      title: text([Validators.maxLength(100)]),
      mobile: text([Validators.required, egyptianMobileValidator]),
      email: text([Validators.email, Validators.maxLength(254)]),
    }),
  });

  constructor() {
    this.loading.set(true);
    forkJoin([this.api.get(), this.reference.governorates()]).subscribe({
      next: ([profile, governorates]) => {
        this.governorates.set(governorates);
        this.show(profile.value, profile.etag);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  /** Reads the profile again, e.g. after someone else saved it (412). */
  reload(): void {
    this.loading.set(true);
    this.api.get().subscribe({
      next: (profile) => {
        this.show(profile.value, profile.etag);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.api.update(this.request(), this.etag).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.show(saved.value, saved.etag);
        this.toasts.show({ kind: 'success', messageKey: 'admin.saved' });
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (this.errors.handle(error).stale) {
          this.reload();
        }
      },
    });
  }

  private show(profile: OrganizationProfile, etag: string): void {
    this.etag = etag;
    this.profile.set(profile);
    const rep = profile.representative;
    this.form.reset({
      legalNameAr: profile.legalNameAr,
      legalNameEn: profile.legalNameEn,
      taxRegistrationNo: profile.taxRegistrationNo,
      etaActivityCode: profile.etaActivityCode ?? '',
      facilityLicenseType: profile.facilityLicenseType ?? '',
      facilityLicenseNo: profile.facilityLicenseNo ?? '',
      facilityLicenseExpiry: profile.facilityLicenseExpiry ?? '',
      governorateCode: profile.governorateCode,
      city: profile.city,
      address: profile.address,
      phone: nationalPhone(profile.phone),
      email: profile.email,
      defaultLocale: profile.defaultLocale,
      representative: {
        nameAr: rep.nameAr,
        nameEn: rep.nameEn,
        title: rep.title ?? '',
        mobile: nationalPhone(rep.mobile),
        email: rep.email ?? '',
      },
    });
  }

  private request(): OrganizationUpdate {
    const v = this.form.getRawValue();
    return {
      legalNameAr: v.legalNameAr.trim(),
      legalNameEn: v.legalNameEn.trim(),
      taxRegistrationNo: v.taxRegistrationNo.trim(),
      etaActivityCode: orNull(v.etaActivityCode),
      facilityLicenseType: orNull(v.facilityLicenseType),
      facilityLicenseNo: orNull(v.facilityLicenseNo),
      facilityLicenseExpiry: orNull(v.facilityLicenseExpiry),
      governorateCode: v.governorateCode,
      city: v.city.trim(),
      address: v.address.trim(),
      phone: toNationalPhone(v.phone),
      email: v.email.trim(),
      defaultLocale: v.defaultLocale as Locale,
      representative: {
        nameAr: v.representative.nameAr.trim(),
        nameEn: v.representative.nameEn.trim(),
        title: orNull(v.representative.title),
        mobile: toNationalPhone(v.representative.mobile),
        email: orNull(v.representative.email),
      },
    };
  }
}
