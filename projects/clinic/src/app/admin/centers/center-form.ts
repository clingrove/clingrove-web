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
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgPageHeader,
  ClgProgressBar,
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
    ClgControlErrorPipe,
    ClgInput,
    ClgPhoneInput,
    ClgPageHeader,
    ClgProgressBar,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-4xl flex-col gap-6">
      <clg-page-header
        eyebrowKey="admin.centers.title"
        [titleKey]="id() ? 'admin.centers.edit' : 'admin.centers.new'"
      />
      @if (loading()) {
        <clg-progress-bar />
      }
      <form
        class="flex flex-col gap-6 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
        [formGroup]="form"
        (ngSubmit)="save()"
        novalidate
      >
        @let f = form.controls;
        <clg-bilingual-field
          labelKey="admin.fields.centerName"
          arField="nameAr"
          enField="nameEn"
          [ar]="f.nameAr"
          [en]="f.nameEn"
        />
        <div class="grid gap-4 sm:grid-cols-3">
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
        </div>

        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1 text-sm font-medium text-ink-700">
            {{ 'admin.fields.centerSpecialties' | transloco }}
          </legend>
          @if (specialtyOptions().length === 0 && !loading()) {
            <p class="text-sm text-ink-600" data-testid="no-specialties">
              {{ 'admin.centers.noSpecialties' | transloco }}
            </p>
          }
          <ul class="flex flex-wrap gap-2">
            @for (s of specialtyOptions(); track s.id) {
              <li>
                <label
                  class="flex items-center gap-2 rounded-md border border-ink-200 bg-surface px-3 py-1.5 text-sm hover:bg-forest-50 has-checked:border-forest-300 has-checked:bg-forest-50"
                  [class.text-ink-400]="!s.active"
                >
                  <input
                    type="checkbox"
                    class="size-4 accent-forest-700"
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
            <p class="text-xs text-danger-700" role="alert" data-testid="specialties-error">
              {{ message }}
            </p>
          }
        </fieldset>

        <div class="flex items-center gap-3 border-t border-ink-200 pt-4">
          <button
            clgButton
            variant="primary"
            type="submit"
            data-testid="save"
            [disabled]="saving() || loading()"
          >
            {{ 'admin.actions.save' | transloco }}
          </button>
          <a clgButton variant="ghost" routerLink="/admin/centers">
            {{ 'admin.actions.cancel' | transloco }}
          </a>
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
