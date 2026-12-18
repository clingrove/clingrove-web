import { computed, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { egyptianMobileValidator, toNationalPhone } from '@clingrove/ui';

import {
  Gender,
  GuardianIdType,
  GuardianInput,
  GuardianRelationship,
  IdentityChoice,
  IdentityKind,
  MaritalStatus,
  PersonInput,
} from './intake.models';
import {
  arabicNameValidator,
  cairoToday,
  collapse,
  compact,
  englishNameValidator,
  isMinor,
  nationalIdValidator,
  normalizePassport,
  notFutureValidator,
  opt,
  parseNationalId,
  passportValidator,
  toAsciiDigits,
} from './rules';

const EGYPT = 'EG';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(validators: ValidatorFn[] = [], value = ''): FormControl<string> {
  return new FormControl(value, { nonNullable: true, validators });
}

function sibling<T>(control: AbstractControl, name: string): T | undefined {
  return control.parent?.get(name)?.value as T | undefined;
}

/**
 * Required once any field of its group is filled: the emergency contact is optional, but all or
 * nothing (name, relationship and mobile).
 */
const requiredIfAnyFilled: ValidatorFn = (control) => {
  const group = control.parent as FormGroup | null;
  const anyFilled =
    !!group && Object.values(group.getRawValue()).some((v) => collapse(v as string) !== '');
  return anyFilled ? Validators.required(control) : null;
};

function toggle(control: AbstractControl, on: boolean): void {
  if (on && control.disabled) {
    control.enable({ emitEvent: false });
  } else if (!on && control.enabled) {
    control.disable({ emitEvent: false });
  }
}

/**
 * One person's form (LLD-PAT-02 §5) with the desk's rules (LLD-PAT-01 §6): ID type and number
 * (gender and date of birth locked when read from a National ID), names, marital status and
 * occupation for an adult only, contact, an optional emergency contact for an adult, one adult
 * guardian for a minor, optional insurance and referral source.
 * Lives in memory only; nothing is written to browser storage.
 */
export class PersonForm {
  readonly identity = new FormGroup({
    choice: new FormControl<IdentityChoice>('NATIONAL_ID', { nonNullable: true }),
    nationalId: text([Validators.required, nationalIdValidator(() => this.today())]),
    passportNumber: text([Validators.required, passportValidator]),
    nationality: text([
      Validators.required,
      (c) =>
        sibling(c, 'choice') === 'PASSPORT' && c.value === EGYPT
          ? { 'patient.passport-nationality-required': true }
          : null,
    ]),
  });

  readonly personal = new FormGroup({
    nameAr: text([Validators.required, Validators.maxLength(150), arabicNameValidator]),
    nameEn: text([Validators.required, Validators.maxLength(150), englishNameValidator]),
    gender: new FormControl<Gender | ''>('', {
      nonNullable: true,
      validators: Validators.required,
    }),
    dateOfBirth: text([
      Validators.required,
      notFutureValidator(() => this.today()),
      (c) =>
        !!c.value &&
        this.identity.controls.choice.value === 'NO_ID_MINOR' &&
        !isMinor(c.value as string, this.today())
          ? { 'patient.identity-kind-mismatch': true }
          : null,
    ]),
    maritalStatus: new FormControl<MaritalStatus | ''>('', { nonNullable: true }),
    occupation: text([Validators.maxLength(100)]),
  });

  readonly contact = new FormGroup({
    mobile: text([Validators.required, egyptianMobileValidator]),
    governorateCode: text([Validators.required]),
    city: text([Validators.maxLength(100)]),
    address: text([Validators.maxLength(300)]),
  });

  /** Optional for an adult, all or nothing; off for a minor. Left blank, none is sent. */
  readonly emergency = new FormGroup({
    name: text([requiredIfAnyFilled, Validators.maxLength(150)]),
    relationship: text([requiredIfAnyFilled, Validators.maxLength(50)]),
    mobile: text([requiredIfAnyFilled, egyptianMobileValidator]),
  });

  /** Required for a minor (`patient.guardian-required`); off for an adult. */
  readonly guardian = new FormGroup({
    relationship: new FormControl<GuardianRelationship | ''>('', {
      nonNullable: true,
      validators: Validators.required,
    }),
    relationshipNote: text([
      Validators.maxLength(100),
      (c) =>
        sibling(c, 'relationship') === 'OTHER' && collapse(c.value as string) === ''
          ? { 'patient.guardian-relationship-note-required': true }
          : null,
    ]),
    nameAr: text([Validators.required, Validators.maxLength(150), arabicNameValidator]),
    nameEn: text([Validators.maxLength(150), englishNameValidator]),
    mobile: text([Validators.required, egyptianMobileValidator]),
    idType: new FormControl<GuardianIdType>('NATIONAL_ID', { nonNullable: true }),
    idNumber: text([Validators.required, (c) => this.guardianIdError(c)]),
    idCountry: text([Validators.required]),
    dateOfBirth: text([Validators.required, (c) => this.guardianDobError(c)]),
  });

  readonly extra = new FormGroup({
    hasInsurance: new FormControl(false, { nonNullable: true }),
    payerId: text([Validators.required, Validators.pattern(UUID)]),
    memberNo: text([Validators.required, Validators.maxLength(50)]),
    referralSourceId: text(),
  });

  readonly form = new FormGroup({
    identity: this.identity,
    personal: this.personal,
    contact: this.contact,
    emergency: this.emergency,
    guardian: this.guardian,
    extra: this.extra,
  });

  /** The ID type the controls were last set up for. */
  private appliedChoice: IdentityChoice | null = null;

  /** Bumped on every change, so the computed values below follow the form (zoneless). */
  private readonly version = signal(0);

  readonly choice = computed(() => {
    this.version();
    return this.identity.controls.choice.value;
  });

  /** Gender and DOB read from a valid National ID (locked, PAT-D7), or null. */
  readonly fromNationalId = computed(() => {
    this.version();
    if (this.identity.controls.choice.value !== 'NATIONAL_ID') {
      return null;
    }
    const check = parseNationalId(this.identity.controls.nationalId.value, this.today());
    return check.ok ? check.facts : null;
  });

  /** Under 18 by the date of birth; a child without ID counts as a minor until a DOB says otherwise. */
  readonly minor = computed(() => {
    this.version();
    const dob = this.fromNationalId()?.dateOfBirth ?? this.personal.controls.dateOfBirth.value;
    return dob ? isMinor(dob, this.today()) : this.choice() === 'NO_ID_MINOR';
  });

  /** Marital status and occupation are not asked for a minor or a child without ID. */
  readonly hideAdultFields = computed(() => this.minor() || this.choice() === 'NO_ID_MINOR');

  readonly hasInsurance = computed(() => {
    this.version();
    return this.extra.controls.hasInsurance.value;
  });

  readonly guardianPassport = computed(() => {
    this.version();
    return this.guardian.controls.idType.value === 'PASSPORT';
  });

  readonly guardianNoteShown = computed(() => {
    this.version();
    return this.guardian.controls.relationship.value === 'OTHER';
  });

  /** Arabic name the English one was last suggested for, and that suggestion. */
  readonly suggestion = signal<{ nameAr: string; nameEn: string } | null>(null);

  constructor(private readonly today: () => string = cairoToday) {
    this.apply();
    this.form.valueChanges.subscribe(() => this.apply());
  }

  /** Marks everything touched and says whether the form may be sent. */
  validate(): boolean {
    this.apply();
    this.form.markAllAsTouched();
    this.form.updateValueAndValidity();
    return this.form.valid;
  }

  /** Contact and guardian of the previous child, for the next one (guardian path). */
  copyFamilyFrom(other: PersonForm): void {
    const c = other.contact.getRawValue();
    this.contact.patchValue({
      mobile: c.mobile,
      governorateCode: c.governorateCode,
      city: c.city,
      address: c.address,
    });
    this.guardian.patchValue(other.guardian.getRawValue());
    this.identity.controls.choice.setValue(other.identity.controls.choice.value);
  }

  /** One `patients[]` entry of POST submissions. */
  toInput(): PersonInput {
    const id = this.identity.getRawValue();
    const p = this.personal.getRawValue();
    const c = this.contact.getRawValue();
    const x = this.extra.getRawValue();
    const minor = this.minor();
    let kind: IdentityKind;
    let number: string | undefined;
    if (id.choice === 'NATIONAL_ID') {
      kind = minor ? 'MINOR_OWN_ID' : 'NATIONAL_ID';
      number = toAsciiDigits(id.nationalId);
    } else if (id.choice === 'PASSPORT') {
      kind = 'PASSPORT';
      number = normalizePassport(id.passportNumber);
    } else {
      kind = 'NO_ID_MINOR';
    }
    const derived = id.choice === 'NATIONAL_ID';
    const e = this.emergency.getRawValue();
    return compact({
      identity: compact({ kind, number }),
      nameAr: collapse(p.nameAr),
      nameEn: opt(p.nameEn),
      gender: derived ? undefined : (p.gender as Gender),
      dateOfBirth: derived ? undefined : p.dateOfBirth,
      nationality: derived ? EGYPT : id.nationality,
      maritalStatus: this.hideAdultFields() ? undefined : p.maritalStatus || undefined,
      occupation: this.hideAdultFields() ? undefined : opt(p.occupation),
      mobile: toNationalPhone(c.mobile),
      address: compact({
        governorateCode: c.governorateCode,
        city: opt(c.city),
        address: opt(c.address),
      }),
      emergencyContacts:
        minor || [e.name, e.relationship, e.mobile].every((v) => collapse(v) === '')
          ? []
          : [
              {
                name: collapse(e.name),
                relationship: collapse(e.relationship),
                mobile: toNationalPhone(e.mobile),
              },
            ],
      coverages: x.hasInsurance
        ? [{ payerId: x.payerId, memberNo: collapse(x.memberNo), primary: true }]
        : [],
      referralSourceId: x.referralSourceId || undefined,
      guardians: minor ? [this.guardianInput()] : [],
    });
  }

  private guardianInput(): GuardianInput {
    const g = this.guardian.getRawValue();
    const passport = g.idType === 'PASSPORT';
    return compact({
      relationship: g.relationship as GuardianRelationship,
      relationshipNote: g.relationship === 'OTHER' ? opt(g.relationshipNote) : undefined,
      nameAr: collapse(g.nameAr),
      nameEn: opt(g.nameEn),
      mobile: toNationalPhone(g.mobile),
      idType: g.idType,
      idNumber: passport ? normalizePassport(g.idNumber) : toAsciiDigits(g.idNumber),
      idCountry: passport ? opt(g.idCountry)?.toUpperCase() : undefined,
      dateOfBirth: passport ? opt(g.dateOfBirth) : undefined,
      primary: true,
    });
  }

  /** Enables, locks and fills controls from the current values; never emits. */
  private apply(): void {
    const id = this.identity.controls;
    const choice = id.choice.value;
    toggle(id.nationalId, choice === 'NATIONAL_ID');
    toggle(id.passportNumber, choice === 'PASSPORT');
    toggle(id.nationality, choice !== 'NATIONAL_ID');
    if (choice !== this.appliedChoice) {
      // As the desk: only when the ID type changes, so a typed value is kept.
      this.appliedChoice = choice;
      if (choice === 'NO_ID_MINOR' && !id.nationality.value) {
        id.nationality.setValue(EGYPT, { emitEvent: false });
      }
      if (choice === 'PASSPORT' && id.nationality.value === EGYPT) {
        id.nationality.setValue('', { emitEvent: false });
      }
    }

    const { gender, dateOfBirth } = this.personal.controls;
    const check =
      choice === 'NATIONAL_ID' ? parseNationalId(id.nationalId.value, this.today()) : null;
    if (check?.ok) {
      gender.setValue(check.facts.gender, { emitEvent: false });
      dateOfBirth.setValue(check.facts.dateOfBirth, { emitEvent: false });
      toggle(gender, false);
      toggle(dateOfBirth, false);
    } else if (gender.disabled) {
      toggle(gender, true);
      toggle(dateOfBirth, true);
      gender.setValue('', { emitEvent: false });
      dateOfBirth.setValue('', { emitEvent: false });
    }

    const dob = check?.ok ? check.facts.dateOfBirth : dateOfBirth.value;
    const minor = dob ? isMinor(dob, this.today()) : choice === 'NO_ID_MINOR';
    toggle(this.emergency, !minor);
    toggle(this.guardian, minor);
    if (minor || choice === 'NO_ID_MINOR') {
      // Hidden for a child: a value typed (or kept) earlier is not sent.
      this.personal.controls.maritalStatus.setValue('', { emitEvent: false });
      this.personal.controls.occupation.setValue('', { emitEvent: false });
    }
    if (minor) {
      const passport = this.guardian.controls.idType.value === 'PASSPORT';
      toggle(this.guardian.controls.idCountry, passport);
      toggle(this.guardian.controls.dateOfBirth, passport);
    }
    const insured = this.extra.controls.hasInsurance.value;
    toggle(this.extra.controls.payerId, insured);
    toggle(this.extra.controls.memberNo, insured);

    for (const control of [
      id.nationality,
      dateOfBirth,
      this.guardian.controls.idNumber,
      this.guardian.controls.relationshipNote,
      ...Object.values(this.emergency.controls),
    ]) {
      control.updateValueAndValidity({ emitEvent: false });
    }
    this.form.updateValueAndValidity({ emitEvent: false });
    this.version.update((v) => v + 1);
  }

  private guardianIdError(control: AbstractControl): Record<string, true> | null {
    const value = (control.value as string) ?? '';
    if (value.trim() === '') {
      return null;
    }
    if (sibling(control, 'idType') === 'PASSPORT') {
      return passportValidator(control) as Record<string, true> | null;
    }
    const check = parseNationalId(value, this.today());
    if (!check.ok) {
      return { [check.code]: true };
    }
    return isMinor(check.facts.dateOfBirth, this.today())
      ? { 'patient.guardian-not-adult': true }
      : null;
  }

  private guardianDobError(control: AbstractControl): Record<string, true> | null {
    const value = control.value as string;
    if (!value) {
      return null;
    }
    if (value > this.today()) {
      return { 'patient.date-of-birth-invalid': true };
    }
    return isMinor(value, this.today()) ? { 'patient.guardian-not-adult': true } : null;
  }
}
