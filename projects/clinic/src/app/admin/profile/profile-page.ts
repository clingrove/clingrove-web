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
  ClgSectionCard,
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
    ClgSectionCard,
    ClgSelect,
    ClgPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.profile.title" />
      @if (profile(); as p) {
        @if (loading()) {
          <clg-progress-bar />
        }
        <!-- Set by the platform: shown, never edited here. -->
        <clg-section-card titleKey="admin.profile.sections.registration">
          <dl
            class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            data-testid="read-only"
          >
            <div class="flex flex-col gap-1">
              <dt class="text-sm text-ink-600">
                {{ 'admin.fields.commercialRegistrationNo' | transloco }}
              </dt>
              <dd class="font-medium text-ink-900">
                <span dir="ltr">{{ p.commercialRegistrationNo }}</span>
              </dd>
            </div>
            <div class="flex flex-col gap-1">
              <dt class="text-sm text-ink-600">
                {{ 'admin.fields.subscriptionPlan' | transloco }}
              </dt>
              <dd class="font-medium text-ink-900">
                {{ 'admin.plan.' + p.subscriptionPlan | transloco }}
              </dd>
            </div>
            <div class="flex flex-col items-start gap-1">
              <dt class="text-sm text-ink-600">{{ 'admin.fields.status' | transloco }}</dt>
              <dd>
                <clg-badge [tone]="p.status === 'ACTIVE' ? 'success' : 'danger'">
                  {{ 'admin.orgStatus.' + p.status | transloco }}
                </clg-badge>
              </dd>
            </div>
          </dl>
        </clg-section-card>

        <form class="flex flex-col gap-4" [formGroup]="form" (ngSubmit)="save()" novalidate>
          @let f = form.controls;

          <clg-section-card titleKey="admin.profile.sections.organization">
            <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <clg-bilingual-field
                class="md:col-span-2"
                labelKey="admin.fields.legalName"
                arField="legalNameAr"
                enField="legalNameEn"
                [ar]="f.legalNameAr"
                [en]="f.legalNameEn"
              />
            </div>
            <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
            </div>
          </clg-section-card>

          <clg-section-card titleKey="admin.profile.sections.license">
            <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
            </div>
          </clg-section-card>

          <clg-section-card titleKey="admin.profile.sections.contact">
            <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
                class="md:col-span-2"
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
          </clg-section-card>

          <clg-section-card titleKey="admin.profile.representative">
            <fieldset class="flex flex-col gap-4" [formGroup]="f.representative">
              @let r = f.representative.controls;
              <!-- The section card shows the title; the legend still names the group. -->
              <legend class="sr-only">{{ 'admin.profile.representative' | transloco }}</legend>
              <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                <clg-bilingual-field
                  class="md:col-span-2"
                  labelKey="admin.fields.representativeName"
                  arField="representative.nameAr"
                  enField="representative.nameEn"
                  [ar]="r.nameAr"
                  [en]="r.nameEn"
                />
              </div>
              <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
          </clg-section-card>

          <!-- Stays in view at the bottom of a long form. -->
          <div
            class="sticky bottom-0 z-10 mt-2 flex items-center border-t border-ink-200 bg-paper py-4"
          >
            <button
              clgButton
              variant="primary"
              type="submit"
              class="ms-auto"
              data-testid="save"
              [disabled]="saving()"
            >
              {{ 'admin.actions.save' | transloco }}
            </button>
          </div>
        </form>
      } @else if (loading()) {
        <div class="flex flex-col gap-4" aria-hidden="true" data-testid="profile-skeleton">
          @for (card of skeletonCards; track card) {
            <div class="overflow-hidden rounded-lg border border-ink-200 bg-surface shadow-sm">
              <div class="h-12 border-b border-ink-200 bg-ink-50"></div>
              <div class="grid gap-4 p-6 md:grid-cols-3">
                @for (field of [1, 2, 3]; track field) {
                  <div class="flex flex-col gap-2">
                    <div
                      class="h-3 w-24 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
                    ></div>
                    <div
                      class="h-9 animate-pulse rounded-md bg-ink-100 motion-reduce:animate-none"
                    ></div>
                  </div>
                }
              </div>
            </div>
          }
        </div>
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

  protected readonly skeletonCards = [1, 2, 3];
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
