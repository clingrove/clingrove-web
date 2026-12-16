import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBilingualField,
  ClgButton,
  ClgCheckChip,
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgPageHeader,
  ClgProgressBar,
  ClgSectionCard,
  ClgSelect,
  ClgSelectOption,
  FormErrorsService,
  ToastService,
  egyptianPhoneValidator,
  toNationalPhone,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable, forkJoin } from 'rxjs';

import { AdminCentersApi, AdminReferenceApi, AdminSpecialtiesApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import { Center, CenterRequest, GovernorateItem, Specialty } from '../admin.models';
import { localName, nationalPhone } from '../format';
import { nonEmptyListValidator, notInPastValidator, orNull } from '../validators';

/** Codes the server sends without a field, and the field they belong to. */
const CODE_FIELDS = {
  'center.duplicate-name': 'nameEn',
  'center.specialty-required': 'specialtyIds',
  'center.specialty-inactive': 'specialtyIds',
  'center.specialty-in-use': 'specialtyIds',
} as const;

interface SpecialtyOption {
  id: string;
  nameAr: string;
  nameEn: string;
  active: boolean;
}

function text(validators: ValidatorFn[] = []) {
  return new FormControl('', { nonNullable: true, validators });
}

const required = (max: number) => [Validators.required, Validators.maxLength(max)];

/** Create (`/admin/centers/new`) or edit (`/admin/centers/:id`) a center (§5.3, UC-6). */
@Component({
  selector: 'app-center-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ClgBilingualField,
    ClgButton,
    ClgCheckChip,
    ClgControlErrorPipe,
    ClgInput,
    ClgPhoneInput,
    ClgPageHeader,
    ClgProgressBar,
    ClgSectionCard,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header
        eyebrowKey="admin.centers.title"
        [titleKey]="id() ? 'admin.centers.edit' : 'admin.centers.new'"
      >
        <a clgButton clgPageHeaderActions variant="secondary" routerLink="/admin/centers">
          <svg
            class="size-4 shrink-0 rtl:rotate-180"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M17 10a.75.75 0 0 1-.75.75H5.612l4.158 3.96a.75.75 0 1 1-1.04 1.08l-5.5-5.25a.75.75 0 0 1 0-1.08l5.5-5.25a.75.75 0 1 1 1.04 1.08L5.612 9.25H16.25A.75.75 0 0 1 17 10Z"
              clip-rule="evenodd"
            />
          </svg>
          {{ 'admin.centers.title' | transloco }}
        </a>
      </clg-page-header>
      @if (loading()) {
        <clg-progress-bar />
      }
      <form class="flex flex-col gap-4" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @let f = form.controls;

        <clg-section-card titleKey="admin.centers.sections.center">
          <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <clg-bilingual-field
              class="md:col-span-2"
              labelKey="admin.fields.centerName"
              arField="nameAr"
              enField="nameEn"
              [ar]="f.nameAr"
              [en]="f.nameEn"
            />
          </div>
        </clg-section-card>

        <clg-section-card titleKey="admin.centers.sections.license">
          <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <clg-input
              labelKey="admin.fields.mohLicenseNo"
              field="mohLicenseNo"
              dir="ltr"
              formControlName="mohLicenseNo"
              [error]="f.mohLicenseNo | clgControlError"
            />
            <clg-input
              type="date"
              labelKey="admin.fields.mohLicenseExpiry"
              field="mohLicenseExpiry"
              formControlName="mohLicenseExpiry"
              [error]="f.mohLicenseExpiry | clgControlError"
            />
            <clg-input
              labelKey="admin.fields.etaBranchCode"
              field="etaBranchCode"
              dir="ltr"
              formControlName="etaBranchCode"
              [error]="f.etaBranchCode | clgControlError"
            />
          </div>
        </clg-section-card>

        <clg-section-card titleKey="admin.centers.sections.location">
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
          </div>
        </clg-section-card>

        <clg-section-card titleKey="admin.fields.centerSpecialties">
          <fieldset class="flex flex-col gap-2">
            <!-- The section card shows the title; the legend still names the group. -->
            <legend class="sr-only">{{ 'admin.fields.centerSpecialties' | transloco }}</legend>
            @if (specialtyOptions().length === 0 && !loading()) {
              <p class="text-sm text-ink-600" data-testid="no-specialties">
                {{ 'admin.centers.noSpecialties' | transloco }}
              </p>
            }
            <ul class="flex flex-wrap gap-2">
              @for (s of specialtyOptions(); track s.id) {
                <li>
                  <label clgCheckChip [class.text-ink-500]="!s.active">
                    <input
                      type="checkbox"
                      data-testid="center-specialty"
                      [value]="s.id"
                      [checked]="chosen().includes(s.id)"
                      [disabled]="!s.active && !chosen().includes(s.id)"
                      (change)="toggle(s.id, $event)"
                    />
                    <span>{{ name(s) }}</span>
                    @if (!s.active) {
                      <span class="text-xs">({{ 'admin.status.inactive' | transloco }})</span>
                    }
                  </label>
                </li>
              }
            </ul>
            @if (
              (f.specialtyIds | clgControlError) ?? formErrors.errors()['specialtyIds'];
              as message
            ) {
              <p
                class="flex items-start gap-1.5 text-sm text-danger-700"
                role="alert"
                data-testid="specialties-error"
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
          </fieldset>
        </clg-section-card>

        <!-- Stays in view at the bottom of a long form. -->
        <div
          class="sticky bottom-0 z-10 mt-2 flex flex-wrap items-center gap-2 border-t border-ink-200 bg-paper py-4"
        >
          <a clgButton variant="ghost" routerLink="/admin/centers">
            {{ 'admin.actions.cancel' | transloco }}
          </a>
          <button
            clgButton
            variant="primary"
            type="submit"
            class="ms-auto"
            data-testid="save"
            [disabled]="saving() || loading()"
          >
            {{ 'admin.actions.save' | transloco }}
          </button>
        </div>
      </form>
    </section>
  `,
})
export class CenterForm implements OnInit {
  private readonly centersApi = inject(AdminCentersApi);
  private readonly specialtiesApi = inject(AdminSpecialtiesApi);
  private readonly reference = inject(AdminReferenceApi);
  private readonly errors = inject(AdminErrors);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  protected readonly formErrors = inject(FormErrorsService);

  /** Route parameter; missing when creating. */
  readonly id = input<string>();

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private readonly governorates = signal<GovernorateItem[]>([]);
  private readonly specialties = signal<Specialty[]>([]);
  private readonly center = signal<Center | null>(null);
  private etag = '';

  readonly form = new FormGroup({
    nameAr: text(required(150)),
    nameEn: text(required(150)),
    mohLicenseNo: text(required(30)),
    mohLicenseExpiry: text([
      Validators.required,
      notInPastValidator(() => this.center()?.mohLicenseExpiry ?? null),
    ]),
    etaBranchCode: text([Validators.maxLength(10)]),
    governorateCode: text([Validators.required]),
    city: text(required(100)),
    address: text(required(300)),
    phone: text([Validators.required, egyptianPhoneValidator]),
    specialtyIds: new FormControl<string[]>([], {
      nonNullable: true,
      validators: [nonEmptyListValidator('center.specialty-required')],
    }),
  });

  protected readonly chosen = signal<string[]>([]);

  protected readonly governorateOptions = computed<ClgSelectOption[]>(() =>
    this.governorates().map((g) => ({ value: g.code, label: localName(g, this.lang()) })),
  );

  /** Active specialties, plus inactive ones the center already offers (they can only be removed). */
  protected readonly specialtyOptions = computed<SpecialtyOption[]>(() => {
    const active = this.specialties().filter((s) => s.active);
    const ids = new Set(active.map((s) => s.id));
    const kept = (this.center()?.specialties ?? []).filter((s) => !ids.has(s.id));
    return [...active, ...kept.map((s) => ({ ...s, active: false }))];
  });

  private readonly lang = computed(() => this.language.language());

  constructor() {
    this.form.controls.specialtyIds.valueChanges.subscribe((ids) => this.chosen.set(ids));
  }

  ngOnInit(): void {
    this.loading.set(true);
    forkJoin([this.reference.governorates(), this.specialtiesApi.list()]).subscribe({
      next: ([governorates, specialties]) => {
        this.governorates.set(governorates);
        this.specialties.set(specialties);
        if (this.id()) {
          this.reload();
        } else {
          this.loading.set(false);
        }
      },
      error: () => this.loading.set(false),
    });
  }

  protected name(item: { nameAr: string; nameEn: string }): string {
    return localName(item, this.lang());
  }

  protected toggle(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const ids = this.form.controls.specialtyIds.value.filter((x) => x !== id);
    this.form.controls.specialtyIds.setValue(checked ? [...ids, id] : ids);
    this.form.controls.specialtyIds.markAsTouched();
    this.formErrors.clear('specialtyIds');
  }

  /** Reads the center and its ETag (again after a 412). */
  reload(): void {
    const id = this.id();
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.centersApi.get(id).subscribe({
      next: ({ value, etag }) => {
        this.show(value, etag);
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
    const id = this.id();
    const body = this.request();
    const call: Observable<unknown> = id
      ? this.centersApi.update(id, body, this.etag)
      : this.centersApi.create(body);
    this.saving.set(true);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.toasts.show({ kind: 'success', messageKey: 'admin.saved' });
        void this.router.navigate(['/admin/centers']);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (this.errors.handle(error, { codeFields: CODE_FIELDS }).stale) {
          this.reload();
        }
      },
    });
  }

  private show(center: Center, etag: string): void {
    this.etag = etag;
    this.center.set(center);
    this.form.reset({
      nameAr: center.nameAr,
      nameEn: center.nameEn,
      mohLicenseNo: center.mohLicenseNo,
      mohLicenseExpiry: center.mohLicenseExpiry,
      etaBranchCode: center.etaBranchCode ?? '',
      governorateCode: center.governorate.code,
      city: center.city,
      address: center.address,
      phone: nationalPhone(center.phone),
      specialtyIds: center.specialties.map((s) => s.id),
    });
  }

  private request(): CenterRequest {
    const v = this.form.getRawValue();
    return {
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      mohLicenseNo: v.mohLicenseNo.trim(),
      mohLicenseExpiry: v.mohLicenseExpiry,
      etaBranchCode: orNull(v.etaBranchCode),
      governorateCode: v.governorateCode,
      city: v.city.trim(),
      address: v.address.trim(),
      phone: toNationalPhone(v.phone),
      specialtyIds: v.specialtyIds,
    };
  }
}
