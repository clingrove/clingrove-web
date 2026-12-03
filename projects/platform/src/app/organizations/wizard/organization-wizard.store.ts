import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { egyptianMobileValidator, egyptianPhoneValidator, toNationalPhone } from '@clingrove/ui';
import { merge, startWith } from 'rxjs';

import {
  CreateOrganizationRequest,
  DoctorTitle,
  Gender,
  GovernorateItem,
  Locale,
  SpecialtyCatalogItem,
  SubscriptionPlan,
} from '../organizations.models';
import {
  commercialRegistrationValidator,
  etaActivityCodeValidator,
  nameKey,
  nationalIdConsistencyValidator,
  nationalIdValidator,
  nonEmptyListValidator,
  notInPastValidator,
  syndicateNoValidator,
  taxRegistrationValidator,
} from './validators';

/** One specialty chosen in step 2: from the catalog, or custom. */
export interface SpecialtyChoice {
  /** Stable key inside the wizard: the catalog code, or `custom:<lower nameEn>`. */
  key: string;
  /** How the request refers to it: the catalog code, or the custom English name. */
  ref: string;
  catalogCode: string | null;
  nameAr: string;
  nameEn: string;
}

export interface CustomSpecialty {
  nameAr: string;
  nameEn: string;
}

const text = (max: number, required = true) =>
  new FormControl('', {
    nonNullable: true,
    validators: required
      ? [Validators.required, Validators.maxLength(max)]
      : [Validators.maxLength(max)],
  });
const email = (required: boolean) =>
  new FormControl('', {
    nonNullable: true,
    validators: [
      ...(required ? [Validators.required] : []),
      Validators.email,
      Validators.maxLength(254),
    ],
  });
const mobile = () =>
  new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, egyptianMobileValidator],
  });
const phone = () =>
  new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, egyptianPhoneValidator],
  });
const date = (...validators: ValidatorFn[]) =>
  new FormControl('', { nonNullable: true, validators });
const list = (...validators: ValidatorFn[]) =>
  new FormControl<string[]>([], { nonNullable: true, validators });

function organizationForm() {
  return new FormGroup({
    legalNameAr: text(200),
    legalNameEn: text(200),
    commercialRegistrationNo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, commercialRegistrationValidator],
    }),
    taxRegistrationNo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, taxRegistrationValidator],
    }),
    etaActivityCode: new FormControl('', {
      nonNullable: true,
      validators: [etaActivityCodeValidator],
    }),
    facilityLicenseType: text(100, false),
    facilityLicenseNo: text(50, false),
    facilityLicenseExpiry: date(notInPastValidator()),
    governorateCode: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    city: text(100),
    address: text(300),
    phone: phone(),
    email: email(true),
    representative: new FormGroup({
      nameAr: text(150),
      nameEn: text(150),
      title: text(100, false),
      mobile: mobile(),
      email: email(false),
    }),
    subscriptionPlan: new FormControl<SubscriptionPlan>('TRIAL', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    defaultLocale: new FormControl<Locale>('ar', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });
}

export type OrganizationForm = ReturnType<typeof organizationForm>;

/** Step 2: at least one specialty in all (the server's @NotEmpty). */
const specialtiesRequired: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const value = group.value as { catalogCodes?: string[]; custom?: CustomSpecialty[] };
  return (value.catalogCodes?.length ?? 0) + (value.custom?.length ?? 0) > 0
    ? null
    : { 'specialty.required': true };
};

function specialtiesForm() {
  return new FormGroup(
    {
      catalogCodes: list(),
      custom: new FormControl<CustomSpecialty[]>([], { nonNullable: true }),
    },
    { validators: [specialtiesRequired] },
  );
}

export type SpecialtiesForm = ReturnType<typeof specialtiesForm>;

function customSpecialtyForm() {
  return new FormGroup({ nameAr: text(150), nameEn: text(150) });
}

export function centerForm(ref: string) {
  return new FormGroup({
    ref: new FormControl(ref, { nonNullable: true }),
    nameAr: text(150),
    nameEn: text(150),
    mohLicenseNo: text(30),
    mohLicenseExpiry: date(Validators.required, notInPastValidator()),
    etaBranchCode: text(10, false),
    governorateCode: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    city: text(100),
    address: text(300),
    phone: phone(),
    specialties: list(nonEmptyListValidator('center.specialty-required')),
  });
}

export type CenterForm = ReturnType<typeof centerForm>;

/** Step 3: at least one center, English names unique in the org (`lower(name_en)`). */
const centersValidator: ValidatorFn = (array: AbstractControl): ValidationErrors | null => {
  const centers = (array as FormArray<CenterForm>).controls;
  if (centers.length === 0) {
    return { 'center.required': true };
  }
  const names = centers.map((c) => nameKey(c.controls.nameEn.value)).filter((n) => n !== '');
  return new Set(names).size === names.length ? null : { 'center.duplicate-name': true };
};

function doctorForm() {
  return new FormGroup(
    {
      gender: new FormControl<Gender | ''>('', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      title: new FormControl<DoctorTitle | ''>('', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      /** Specialty key (see SpecialtyChoice.key). */
      specialty: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      syndicateNo: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, syndicateNoValidator],
      }),
      syndicateCardExpiry: date(Validators.required, notInPastValidator()),
      practiceLicenseNo: text(50, false),
      practiceLicenseExpiry: date(notInPastValidator()),
      nationalId: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, nationalIdValidator],
      }),
      dateOfBirth: date(Validators.required),
      /** Center refs. */
      centers: list(),
    },
    { validators: [nationalIdConsistencyValidator] },
  );
}

export type DoctorForm = ReturnType<typeof doctorForm>;

function orgAdminForm() {
  const doctor = doctorForm();
  doctor.disable();
  return new FormGroup({
    fullNameAr: text(150),
    fullNameEn: text(150),
    email: email(true),
    mobile: mobile(),
    isDoctor: new FormControl(false, { nonNullable: true }),
    doctor,
  });
}

export type OrgAdminForm = ReturnType<typeof orgAdminForm>;

function trimmed(value: string): string {
  return value.trim();
}

function optional(value: string): string | null {
  const v = value.trim();
  return v === '' ? null : v;
}

/**
 * Create-organization wizard state (LLD-TA-01 §14.1): the four step forms, the reference lists
 * and the Idempotency-Key. Provided by the wizard page, so it lives in memory only and is gone
 * when the page is left: nothing is written to localStorage or sessionStorage.
 */
@Injectable()
export class OrganizationWizardStore {
  private readonly destroyRef = inject(DestroyRef);
  private nextCenter = 1;
  private key = crypto.randomUUID();

  readonly catalog = signal<readonly SpecialtyCatalogItem[]>([]);
  readonly governorates = signal<readonly GovernorateItem[]>([]);

  readonly organization = organizationForm();
  readonly specialties = specialtiesForm();
  readonly newCustomSpecialty = customSpecialtyForm();
  readonly centers = new FormArray<CenterForm>([], { validators: [centersValidator] });
  readonly orgAdmin = orgAdminForm();

  /** Set once the organization exists: the wizard may then be left without asking. */
  readonly createdOrgId = signal<string | null>(null);

  private readonly specialtiesValue = toSignal(
    this.specialties.valueChanges.pipe(startWith(this.specialties.getRawValue())),
    { requireSync: true },
  );
  /** Raw values of the center cards, as a signal for the views. */
  readonly centersValue = toSignal(
    this.centers.valueChanges.pipe(startWith(this.centers.getRawValue())),
    { requireSync: true },
  );
  readonly doctorSpecialty = toSignal(
    this.orgAdmin.controls.doctor.controls.specialty.valueChanges.pipe(
      startWith(this.orgAdmin.controls.doctor.controls.specialty.value),
    ),
    { requireSync: true },
  );

  readonly customSpecialties = computed(() => this.specialtiesValue().custom ?? []);
  readonly isDoctor = toSignal(this.orgAdmin.controls.isDoctor.valueChanges, {
    initialValue: false,
  });
  readonly doctorCenters = toSignal(this.orgAdmin.controls.doctor.controls.centers.valueChanges, {
    initialValue: [] as string[],
  });

  /** Step 2 choices, catalog ones first in catalog order: the only specialties steps 3–4 offer. */
  readonly chosenSpecialties = computed<SpecialtyChoice[]>(() => {
    const value = this.specialtiesValue();
    const codes = new Set(value.catalogCodes ?? []);
    const fromCatalog = [...this.catalog()]
      .filter((item) => codes.has(item.code))
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => ({
        key: item.code,
        ref: item.code,
        catalogCode: item.code,
        nameAr: item.nameAr,
        nameEn: item.nameEn,
      }));
    const custom = (value.custom ?? []).map((item) => ({
      key: `custom:${nameKey(item.nameEn)}`,
      ref: item.nameEn.trim(),
      catalogCode: null,
      nameAr: item.nameAr.trim(),
      nameEn: item.nameEn.trim(),
    }));
    return [...fromCatalog, ...custom];
  });

  /** Centers that offer the doctor's specialty: the only ones the doctor can work in (R-2). */
  readonly doctorCenterOptions = computed(() => {
    const specialty = this.doctorSpecialty();
    if (!specialty) {
      return [];
    }
    return this.centersValue()
      .filter((center) => (center.specialties ?? []).includes(specialty))
      .map((center) => ({
        ref: center.ref ?? '',
        nameAr: center.nameAr ?? '',
        nameEn: center.nameEn ?? '',
      }));
  });

  constructor() {
    this.addCenter();
    this.centers.markAsPristine();

    // Dropping a specialty in step 2 drops it from centers and from the doctor.
    this.specialties.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.pruneSpecialties());
    // Changing centers or the doctor's specialty drops centers that no longer match.
    merge(this.centers.valueChanges, this.orgAdmin.controls.doctor.controls.specialty.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.pruneDoctorCenters());
    this.orgAdmin.controls.isDoctor.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((isDoctor) => {
        const doctor = this.orgAdmin.controls.doctor;
        if (isDoctor) {
          doctor.enable();
        } else {
          doctor.disable();
        }
      });
  }

  /** The Idempotency-Key of this wizard's create request. */
  idempotencyKey(): string {
    return this.key;
  }

  /**
   * Called after the server rejected the request for good (4xx): nothing was created, but the
   * server keeps that answer under the key, so the corrected request needs a new one.
   */
  renewIdempotencyKey(): void {
    this.key = crypto.randomUUID();
  }

  /** True while the user has typed something that is not saved yet. */
  hasUnsavedChanges(): boolean {
    if (this.createdOrgId()) {
      return false;
    }
    return [this.organization, this.specialties, this.centers, this.orgAdmin].some((f) => f.dirty);
  }

  // Step 2

  toggleCatalogSpecialty(code: string, checked: boolean): void {
    const control = this.specialties.controls.catalogCodes;
    const codes = control.value.filter((c) => c !== code);
    control.setValue(checked ? [...codes, code] : codes);
    control.markAsDirty();
  }

  /** Adds the custom specialty typed in newCustomSpecialty; false if it is invalid or taken. */
  addCustomSpecialty(): boolean {
    const form = this.newCustomSpecialty;
    form.markAllAsTouched();
    const nameEn = form.controls.nameEn;
    const taken = new Set([
      ...this.catalog().map((item) => nameKey(item.nameEn)),
      ...this.specialties.controls.custom.value.map((item) => nameKey(item.nameEn)),
    ]);
    if (nameEn.valid && taken.has(nameKey(nameEn.value))) {
      nameEn.setErrors({ 'specialty.duplicate': true });
    }
    if (form.invalid) {
      return false;
    }
    const custom = this.specialties.controls.custom;
    custom.setValue([
      ...custom.value,
      { nameAr: form.controls.nameAr.value.trim(), nameEn: nameEn.value.trim() },
    ]);
    custom.markAsDirty();
    form.reset();
    return true;
  }

  removeCustomSpecialty(index: number): void {
    const custom = this.specialties.controls.custom;
    custom.setValue(custom.value.filter((_, i) => i !== index));
    custom.markAsDirty();
  }

  // Step 3

  addCenter(): CenterForm {
    const center = centerForm(`c${this.nextCenter++}`);
    this.centers.push(center);
    this.centers.markAsDirty();
    return center;
  }

  removeCenter(index: number): void {
    this.centers.removeAt(index);
    this.centers.markAsDirty();
  }

  toggleCenterSpecialty(center: CenterForm, key: string, checked: boolean): void {
    const control = center.controls.specialties;
    const keys = control.value.filter((k) => k !== key);
    control.setValue(checked ? [...keys, key] : keys);
    control.markAsDirty();
    control.markAsTouched();
  }

  // Step 4

  toggleDoctorCenter(ref: string, checked: boolean): void {
    const control = this.orgAdmin.controls.doctor.controls.centers;
    const refs = control.value.filter((r) => r !== ref);
    control.setValue(checked ? [...refs, ref] : refs);
    control.markAsDirty();
  }

  /** The create request (LLD-TA-01 §9.1) from the four steps. */
  toRequest(): CreateOrganizationRequest {
    const org = this.organization.getRawValue();
    const refOf = new Map(this.chosenSpecialties().map((s) => [s.key, s.ref]));
    const admin = this.orgAdmin.getRawValue();
    const doctor = admin.doctor;
    return {
      organization: {
        legalNameAr: trimmed(org.legalNameAr),
        legalNameEn: trimmed(org.legalNameEn),
        commercialRegistrationNo: trimmed(org.commercialRegistrationNo),
        taxRegistrationNo: trimmed(org.taxRegistrationNo),
        etaActivityCode: optional(org.etaActivityCode),
        facilityLicenseType: optional(org.facilityLicenseType),
        facilityLicenseNo: optional(org.facilityLicenseNo),
        facilityLicenseExpiry: optional(org.facilityLicenseExpiry),
        governorateCode: org.governorateCode,
        city: trimmed(org.city),
        address: trimmed(org.address),
        phone: toNationalPhone(org.phone),
        email: trimmed(org.email).toLowerCase(),
        representative: {
          nameAr: trimmed(org.representative.nameAr),
          nameEn: trimmed(org.representative.nameEn),
          title: optional(org.representative.title),
          mobile: toNationalPhone(org.representative.mobile),
          email: optional(org.representative.email)?.toLowerCase() ?? null,
        },
        subscriptionPlan: org.subscriptionPlan,
        defaultLocale: org.defaultLocale,
      },
      specialties: this.chosenSpecialties().map((s) =>
        s.catalogCode ? { catalogCode: s.catalogCode } : { nameAr: s.nameAr, nameEn: s.nameEn },
      ),
      centers: this.centers.getRawValue().map((center) => ({
        ref: center.ref,
        nameAr: trimmed(center.nameAr),
        nameEn: trimmed(center.nameEn),
        mohLicenseNo: trimmed(center.mohLicenseNo),
        mohLicenseExpiry: center.mohLicenseExpiry,
        etaBranchCode: optional(center.etaBranchCode),
        governorateCode: center.governorateCode,
        city: trimmed(center.city),
        address: trimmed(center.address),
        phone: toNationalPhone(center.phone),
        specialties: center.specialties.map((key) => refOf.get(key) ?? key),
      })),
      orgAdmin: {
        fullNameAr: trimmed(admin.fullNameAr),
        fullNameEn: trimmed(admin.fullNameEn),
        email: trimmed(admin.email).toLowerCase(),
        mobile: toNationalPhone(admin.mobile),
        doctor: admin.isDoctor
          ? {
              gender: doctor.gender as Gender,
              title: doctor.title as DoctorTitle,
              specialty: refOf.get(doctor.specialty) ?? doctor.specialty,
              syndicateNo: trimmed(doctor.syndicateNo),
              syndicateCardExpiry: doctor.syndicateCardExpiry,
              practiceLicenseNo: optional(doctor.practiceLicenseNo),
              practiceLicenseExpiry: optional(doctor.practiceLicenseExpiry),
              nationalId: trimmed(doctor.nationalId),
              dateOfBirth: doctor.dateOfBirth,
              centers: doctor.centers,
            }
          : null,
      },
    };
  }

  private pruneSpecialties(): void {
    const keys = new Set(this.chosenSpecialties().map((s) => s.key));
    for (const center of this.centers.controls) {
      const control = center.controls.specialties;
      const kept = control.value.filter((key) => keys.has(key));
      if (kept.length !== control.value.length) {
        control.setValue(kept);
      }
    }
    const specialty = this.orgAdmin.controls.doctor.controls.specialty;
    if (specialty.value && !keys.has(specialty.value)) {
      specialty.setValue('');
    }
  }

  private pruneDoctorCenters(): void {
    const control = this.orgAdmin.controls.doctor.controls.centers;
    const allowed = new Set(this.doctorCenterOptions().map((c) => c.ref));
    const kept = control.value.filter((ref) => allowed.has(ref));
    if (kept.length !== control.value.length) {
      control.setValue(kept);
    }
  }
}
