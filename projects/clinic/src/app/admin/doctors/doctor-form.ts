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
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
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
  ClgPageHeader,
  ClgPhoneInput,
  ClgProgressBar,
  ClgSectionCard,
  ClgSelect,
  ClgSelectOption,
  FormErrorsService,
  ToastService,
  egyptianMobileValidator,
  errorKey,
  toNationalPhone,
} from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, forkJoin } from 'rxjs';

import { AdminCentersApi, AdminSpecialtiesApi, DoctorsApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import {
  Center,
  DOCTOR_TITLES,
  Doctor,
  DoctorCreateRequest,
  DoctorUpdateRequest,
  GENDERS,
  Specialty,
} from '../admin.models';
import { localName, nationalPhone } from '../format';
import { digitsValidator, notInPastValidator, orNull } from '../validators';
import { CenterPicker, selectableCenters } from './center-picker';
import { NID_MISMATCH, nationalIdMatchValidator, nationalIdValidator } from './national-id';

/** Codes the server sends without a field, and the field they belong to. */
const CODE_FIELDS = {
  'user.email-taken': 'email',
  'doctor.duplicate-national-id': 'nationalId',
  'doctor.national-id-invalid': 'nationalId',
  'doctor.national-id-mismatch': 'nationalId',
  'doctor.duplicate-syndicate-no': 'syndicateNo',
  'doctor.specialty-invalid': 'specialtyId',
  'doctor.has-assignments': 'specialtyId',
  'doctor.center-specialty-mismatch': 'centerIds',
  'center.inactive': 'centerIds',
} as const;

/** When editing, the National ID and birth date are sent together or not at all. */
export const IDENTITY_BOTH = 'validation.identity-both';

function text(validators: ValidatorFn[] = []) {
  return new FormControl('', { nonNullable: true, validators });
}

const required = (max: number) => [Validators.required, Validators.maxLength(max)];

function identityBothValidator(group: AbstractControl): ValidationErrors | null {
  const id = ((group.get('nationalId')?.value as string) ?? '').trim();
  const dob = (group.get('dateOfBirth')?.value as string) ?? '';
  return !id === !dob ? null : { [IDENTITY_BOTH]: true };
}

/**
 * Create (`/admin/doctors/new`) or edit (`/admin/doctors/:id`) a doctor and their login
 * (§5.4, §5.5, UC-7). When editing, the National ID and birth date are never loaded: they are
 * empty and only sent to change them. The specialty is locked while the doctor has centers (R-4).
 */
@Component({
  selector: 'app-doctor-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ClgBilingualField,
    ClgButton,
    ClgControlErrorPipe,
    ClgInput,
    ClgPageHeader,
    ClgPhoneInput,
    ClgProgressBar,
    ClgSelect,
    CenterPicker,
    ClgSectionCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header
        eyebrowKey="admin.doctors.title"
        [titleKey]="id() ? 'admin.doctors.edit' : 'admin.doctors.new'"
      >
        <a clgButton clgPageHeaderActions variant="secondary" routerLink="/admin/doctors">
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
          {{ 'admin.doctors.title' | transloco }}
        </a>
      </clg-page-header>
      @if (loading()) {
        <clg-progress-bar />
      }
      <form class="flex flex-col gap-4" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @let f = form.controls;

        <clg-section-card titleKey="admin.doctors.sections.doctor">
          <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <clg-bilingual-field
              class="md:col-span-2"
              labelKey="admin.doctors.fields.name"
              arField="fullNameAr"
              enField="fullNameEn"
              [ar]="f.fullNameAr"
              [en]="f.fullNameEn"
            />
          </div>
          <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <clg-select
              labelKey="admin.doctors.fields.gender"
              placeholderKey="admin.choose"
              field="gender"
              [options]="genderOptions"
              formControlName="gender"
              [error]="f.gender | clgControlError"
            />
            <clg-select
              labelKey="admin.doctors.fields.title"
              placeholderKey="admin.choose"
              field="title"
              [options]="titleOptions"
              formControlName="title"
              [error]="f.title | clgControlError"
            />
            <div class="flex flex-col gap-1 md:col-span-2 lg:col-span-1">
              <clg-select
                labelKey="admin.doctors.fields.specialty"
                placeholderKey="admin.choose"
                field="specialtyId"
                [options]="specialtyOptions()"
                formControlName="specialtyId"
                [error]="f.specialtyId | clgControlError"
              />
              @if (specialtyLocked()) {
                <p class="text-sm text-ink-600" data-testid="specialty-locked">
                  {{ 'admin.doctors.specialtyLocked' | transloco }}
                </p>
              }
            </div>
          </div>
        </clg-section-card>

        <clg-section-card titleKey="admin.doctors.sections.license">
          <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <clg-input
              labelKey="admin.doctors.fields.syndicateNo"
              field="syndicateNo"
              dir="ltr"
              inputmode="numeric"
              formControlName="syndicateNo"
              [error]="f.syndicateNo | clgControlError"
            />
            <clg-input
              type="date"
              labelKey="admin.doctors.fields.syndicateCardExpiry"
              field="syndicateCardExpiry"
              formControlName="syndicateCardExpiry"
              [error]="f.syndicateCardExpiry | clgControlError"
            />
            <clg-input
              labelKey="admin.doctors.fields.practiceLicenseNo"
              field="practiceLicenseNo"
              dir="ltr"
              formControlName="practiceLicenseNo"
              [error]="f.practiceLicenseNo | clgControlError"
            />
            <clg-input
              type="date"
              labelKey="admin.doctors.fields.practiceLicenseExpiry"
              field="practiceLicenseExpiry"
              formControlName="practiceLicenseExpiry"
              [error]="f.practiceLicenseExpiry | clgControlError"
            />
          </div>
        </clg-section-card>

        <clg-section-card titleKey="admin.doctors.sections.contact">
          <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <clg-input
              class="xl:col-span-2"
              type="email"
              labelKey="admin.fields.email"
              field="email"
              dir="ltr"
              autocomplete="off"
              formControlName="email"
              [error]="f.email | clgControlError"
            />
            <clg-phone-input labelKey="admin.fields.mobile" field="mobile" [control]="f.mobile" />
          </div>
        </clg-section-card>

        <clg-section-card titleKey="admin.doctors.identity">
          @if (doctor(); as d) {
            <p class="text-sm text-ink-600" data-testid="identity-hint">
              {{ 'admin.doctors.identityKeep' | transloco }}
              <span dir="ltr" class="font-mono">{{ d.nationalIdMasked }}</span>
            </p>
          }
          <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <clg-input
              labelKey="admin.doctors.fields.nationalId"
              field="nationalId"
              dir="ltr"
              inputmode="numeric"
              autocomplete="off"
              formControlName="nationalId"
              [error]="(f.nationalId | clgControlError) ?? identityError()"
            />
            <clg-input
              type="date"
              labelKey="admin.doctors.fields.dateOfBirth"
              field="dateOfBirth"
              autocomplete="off"
              formControlName="dateOfBirth"
              [error]="f.dateOfBirth | clgControlError"
            />
          </div>
        </clg-section-card>

        <clg-section-card titleKey="admin.doctors.fields.centers">
          @if (id()) {
            <div class="flex flex-col gap-1 text-sm" data-testid="assigned-centers">
              <span>
                @for (c of doctor()?.centers ?? []; track c.id; let last = $last) {
                  {{ name(c) }}
                  @if (!last) {
                    <span class="text-ink-400" aria-hidden="true"> · </span>
                  }
                } @empty {
                  <span class="text-ink-400">—</span>
                }
              </span>
              <span class="text-ink-600">{{ 'admin.doctors.centersHint' | transloco }}</span>
            </div>
          } @else {
            <div class="flex flex-col gap-2">
              <app-center-picker
                [centers]="centers()"
                [specialtyId]="specialtyId()"
                [value]="centerIds()"
                (valueChange)="setCenters($event)"
              />
              @if (formErrors.errors()['centerIds']; as message) {
                <p
                  class="flex items-start gap-1.5 text-sm text-danger-700"
                  role="alert"
                  data-testid="centers-error"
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
            </div>
          }
        </clg-section-card>

        <!-- Stays in view at the bottom of a long form. -->
        <div
          class="sticky bottom-0 z-10 mt-2 flex flex-wrap items-center gap-2 border-t border-ink-200 bg-paper py-4"
        >
          <a clgButton variant="ghost" routerLink="/admin/doctors">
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
export class DoctorForm implements OnInit {
  private readonly api = inject(DoctorsApi);
  private readonly specialtiesApi = inject(AdminSpecialtiesApi);
  private readonly centersApi = inject(AdminCentersApi);
  private readonly errors = inject(AdminErrors);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  protected readonly formErrors = inject(FormErrorsService);

  /** Route parameter; missing when creating. */
  readonly id = input<string>();

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private readonly specialties = signal<Specialty[]>([]);
  protected readonly centers = signal<Center[]>([]);
  protected readonly doctor = signal<Doctor | null>(null);
  protected readonly specialtyId = signal<string | null>(null);
  protected readonly centerIds = signal<string[]>([]);
  private etag = '';

  readonly form = new FormGroup(
    {
      fullNameAr: text(required(150)),
      fullNameEn: text(required(150)),
      gender: text([Validators.required]),
      title: text([Validators.required]),
      specialtyId: text([Validators.required]),
      syndicateNo: text([Validators.required, digitsValidator(1, 8, 'validation.syndicate-no')]),
      syndicateCardExpiry: text([
        Validators.required,
        notInPastValidator(() => this.doctor()?.syndicateCardExpiry ?? null),
      ]),
      practiceLicenseNo: text([Validators.maxLength(50)]),
      practiceLicenseExpiry: text([
        notInPastValidator(() => this.doctor()?.practiceLicenseExpiry ?? null),
      ]),
      email: text([Validators.required, Validators.email, Validators.maxLength(254)]),
      mobile: text([Validators.required, egyptianMobileValidator]),
      nationalId: text([nationalIdValidator()]),
      dateOfBirth: text(),
    },
    { validators: [nationalIdMatchValidator()] },
  );

  protected readonly genderOptions: ClgSelectOption[] = GENDERS.map((g) => ({
    value: g,
    labelKey: `admin.doctors.genders.${g}`,
  }));
  protected readonly titleOptions: ClgSelectOption[] = DOCTOR_TITLES.map((t) => ({
    value: t,
    labelKey: `admin.doctors.titles.${t}`,
  }));

  /** Active specialties, plus the doctor's own if it was disabled since. */
  protected readonly specialtyOptions = computed<ClgSelectOption[]>(() => {
    const list: { id: string; nameAr: string; nameEn: string }[] = this.specialties().filter(
      (s) => s.active,
    );
    const own = this.doctor()?.specialty;
    if (own && !list.some((s) => s.id === own.id)) {
      list.push(own);
    }
    return list.map((s) => ({ value: s.id, label: localName(s, this.lang()) }));
  });

  /** R-4: no specialty change while the doctor has centers. */
  protected readonly specialtyLocked = computed(() => (this.doctor()?.centers.length ?? 0) > 0);

  private readonly lang = computed(() => this.language.language());

  constructor() {
    this.form.controls.specialtyId.valueChanges.subscribe((id) => {
      this.specialtyId.set(id || null);
      // Only centers offering the new specialty stay chosen (R-2).
      const allowed = new Set(selectableCenters(this.centers(), id).map((c) => c.id));
      this.centerIds.update((ids) => ids.filter((x) => allowed.has(x)));
    });
  }

  ngOnInit(): void {
    const editing = !!this.id();
    if (editing) {
      this.form.controls.email.disable();
      this.form.addValidators(identityBothValidator);
    } else {
      this.form.controls.nationalId.addValidators(Validators.required);
      this.form.controls.dateOfBirth.addValidators(Validators.required);
    }
    this.form.updateValueAndValidity();
    this.loading.set(true);
    forkJoin([this.specialtiesApi.list(), this.centersApi.list(0, 100, true)]).subscribe({
      next: ([specialties, centers]) => {
        this.specialties.set(specialties);
        this.centers.set(centers.content);
        if (editing) {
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

  /** R-12 mismatch, or edit's "both or none", under the National ID once touched. */
  protected identityError(): string | null {
    const f = this.form.controls;
    if (!f.nationalId.touched && !f.dateOfBirth.touched) {
      return null;
    }
    const code = this.form.hasError(NID_MISMATCH)
      ? NID_MISMATCH
      : this.form.hasError(IDENTITY_BOTH)
        ? IDENTITY_BOTH
        : null;
    return code ? this.transloco.translate(errorKey(code)) : null;
  }

  protected setCenters(ids: string[]): void {
    this.centerIds.set(ids);
    this.formErrors.clear('centerIds');
  }

  /** Reads the doctor and its ETag (again after a 412). */
  reload(): void {
    const id = this.id();
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.api.get(id).subscribe({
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
    const call: Observable<unknown> = id
      ? this.api.update(id, this.updateRequest(), this.etag)
      : this.api.create(this.createRequest());
    this.saving.set(true);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.form.controls.nationalId.reset('');
        this.form.controls.dateOfBirth.reset('');
        this.toasts.show({ kind: 'success', messageKey: 'admin.saved' });
        void this.router.navigate(['/admin/doctors']);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (this.errors.handle(error, { codeFields: CODE_FIELDS }).stale) {
          this.reload();
        }
      },
    });
  }

  private show(doctor: Doctor, etag: string): void {
    this.etag = etag;
    this.doctor.set(doctor);
    this.form.reset({
      fullNameAr: doctor.fullNameAr,
      fullNameEn: doctor.fullNameEn,
      gender: doctor.gender,
      title: doctor.title,
      specialtyId: doctor.specialty.id,
      syndicateNo: doctor.syndicateNo,
      syndicateCardExpiry: doctor.syndicateCardExpiry,
      practiceLicenseNo: doctor.practiceLicenseNo ?? '',
      practiceLicenseExpiry: doctor.practiceLicenseExpiry ?? '',
      email: doctor.email,
      mobile: nationalPhone(doctor.mobile),
      nationalId: '',
      dateOfBirth: '',
    });
    if (this.specialtyLocked()) {
      this.form.controls.specialtyId.disable();
    } else {
      this.form.controls.specialtyId.enable();
    }
  }

  private fields() {
    const v = this.form.getRawValue();
    return {
      fullNameAr: v.fullNameAr.trim(),
      fullNameEn: v.fullNameEn.trim(),
      gender: v.gender as DoctorCreateRequest['gender'],
      title: v.title as DoctorCreateRequest['title'],
      specialtyId: v.specialtyId,
      syndicateNo: v.syndicateNo.trim(),
      syndicateCardExpiry: v.syndicateCardExpiry,
      practiceLicenseNo: orNull(v.practiceLicenseNo),
      practiceLicenseExpiry: orNull(v.practiceLicenseExpiry),
      mobile: toNationalPhone(v.mobile),
    };
  }

  private createRequest(): DoctorCreateRequest {
    const v = this.form.getRawValue();
    return {
      ...this.fields(),
      email: v.email.trim().toLowerCase(),
      nationalId: v.nationalId.trim(),
      dateOfBirth: v.dateOfBirth,
      centerIds: this.centerIds(),
    };
  }

  private updateRequest(): DoctorUpdateRequest {
    const v = this.form.getRawValue();
    const body: DoctorUpdateRequest = this.fields();
    if (v.nationalId.trim()) {
      body.nationalId = v.nationalId.trim();
      body.dateOfBirth = v.dateOfBirth;
    }
    return body;
  }
}
