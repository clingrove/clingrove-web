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
import { AuthService } from '@clingrove/auth';
import { egyptianMobileValidator, toNationalPhone } from '@clingrove/ui';
import { map, merge, scan, take } from 'rxjs';

import { cairoToday } from '../../admin/validators';
import { ID_CARD_FIELDS, IdCardFieldKey, IdCardFields, LOW_CONFIDENCE } from '../../scan/scan-api';
import { PatientsApi } from '../patients-api';
import { PayerOption } from '../patients.models';
import {
  isMinor,
  normalizePassport,
  parseNationalId,
  passportValidator,
  patientNationalIdValidator,
  toAsciiDigits,
} from './national-id';
import {
  CONSENT_TEXT_VERSION,
  Gender,
  GuardianIdType,
  GuardianInput,
  GuardianRelationship,
  IdentityChoice,
  IdentityKind,
  MaritalStatus,
  ProvisionalPrefill,
  RegisterRequest,
} from './register.models';

/**
 * The Register patient draft (LLD-PAT-01 §4.4): one form group per step. Provided by the
 * register page, so the draft lives in memory only and is gone when the page closes — personal
 * data is never written to browser storage. Client checks mirror §6.1; the server decides.
 */

export type RegisterStepKey =
  'identity' | 'personal' | 'contact' | 'guardians' | 'coverage' | 'consent' | 'review';

const EGYPT = 'EG';

function text(validators: ValidatorFn[] = [], value = ''): FormControl<string> {
  return new FormControl(value, { nonNullable: true, validators });
}

/** Spaces trimmed and collapsed. */
export function collapse(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

function opt(value: string | null | undefined): string | undefined {
  const v = collapse(value);
  return v === '' ? undefined : v;
}

/** Arabic letters and spaces; at least first and second name. */
export const arabicNameValidator: ValidatorFn = (control) => {
  const value = collapse(control.value as string);
  if (value === '') {
    return null;
  }
  // Tashkeel (combining marks) is allowed and ignored.
  if (!/^[ء-ي٠-٩ـ ]+$/u.test(value.replace(/\p{Mn}/gu, ''))) {
    return { 'patient.name-ar-invalid': true };
  }
  return value.split(' ').length < 2 ? { 'patient.name-ar-too-short': true } : null;
};

/** English letters, spaces and . ' - */
export const englishNameValidator: ValidatorFn = (control) => {
  const value = collapse(control.value as string);
  return value === '' || /^[A-Za-z][A-Za-z .'-]*$/.test(value)
    ? null
    : { 'patient.name-en-invalid': true };
};

function notFuture(today: () => string): ValidatorFn {
  return (control) => {
    const value = control.value as string;
    return value && value > today() ? { 'patient.date-of-birth-invalid': true } : null;
  };
}

/** The value of a sibling control. */
function sibling<T>(control: AbstractControl, name: string): T | undefined {
  return control.parent?.get(name)?.value as T | undefined;
}

/**
 * Required once any field of its group is filled: an emergency contact is optional, but all or
 * nothing (name, relationship and mobile).
 */
export const requiredIfAnyFilled: ValidatorFn = (control) => {
  const group = control.parent as FormGroup | null;
  const anyFilled =
    !!group && Object.values(group.getRawValue()).some((v) => collapse(v as string) !== '');
  return anyFilled ? Validators.required(control) : null;
};

/** No field of an emergency contact filled. */
export function isBlankContact(value: { name?: string; relationship?: string; mobile?: string }) {
  return [value.name, value.relationship, value.mobile].every((v) => collapse(v) === '');
}

export type ContactGroup = FormGroup<{
  name: FormControl<string>;
  relationship: FormControl<string>;
  mobile: FormControl<string>;
}>;

export type GuardianGroup = FormGroup<{
  relationship: FormControl<GuardianRelationship | ''>;
  relationshipNote: FormControl<string>;
  nameAr: FormControl<string>;
  nameEn: FormControl<string>;
  mobile: FormControl<string>;
  idType: FormControl<GuardianIdType>;
  idNumber: FormControl<string>;
  idCountry: FormControl<string>;
  dateOfBirth: FormControl<string>;
}>;

export type CoverageGroup = FormGroup<{
  payerId: FormControl<string>;
  memberNo: FormControl<string>;
  policyNo: FormControl<string>;
  planName: FormControl<string>;
  validUntil: FormControl<string>;
}>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class RegisterStore {
  private readonly auth = inject(AuthService);
  private readonly patientsApi = inject(PatientsApi);
  private readonly destroyRef = inject(DestroyRef);
  readonly today: () => string = cairoToday;

  /** The Provisional being completed (route /patients/{id}/register), or null for a walk-in. */
  readonly provisionalId = signal<string | null>(null);

  readonly identity = new FormGroup({
    centerId: text([Validators.required]),
    choice: new FormControl<IdentityChoice>('NATIONAL_ID', { nonNullable: true }),
    nationalId: text([Validators.required, patientNationalIdValidator(() => this.today())]),
    passportNumber: text([Validators.required, passportValidator]),
    nationality: text([Validators.required, (c) => this.nationalityError(c)]),
    cardExpiry: text(),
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
      notFuture(() => this.today()),
      (c) => this.kindMismatch(c),
    ]),
    maritalStatus: new FormControl<MaritalStatus | ''>('', { nonNullable: true }),
    occupation: text([Validators.maxLength(100)]),
  });

  readonly contact = new FormGroup({
    mobile: text([Validators.required, egyptianMobileValidator]),
    governorateCode: text([Validators.required]),
    city: text([Validators.maxLength(100)]),
    address: text([Validators.maxLength(300)]),
    /** Optional for everyone; a row left blank is not sent. */
    emergencyContacts: new FormArray<ContactGroup>([]),
  });

  readonly guardians = new FormArray<GuardianGroup>([], {
    validators: (c) =>
      this.minorNow() && (c as FormArray).length === 0
        ? { 'patient.guardian-required': true }
        : null,
  });

  readonly coverage = new FormGroup({
    coverages: new FormArray<CoverageGroup>([]),
  });

  readonly consent = new FormGroup({
    dataProcessing: new FormControl(false, {
      nonNullable: true,
      validators: Validators.requiredTrue,
    }),
    idImageStorage: new FormControl(false, { nonNullable: true }),
  });

  /**
   * Counts every change of any step (a guardian added or removed too). The review reads it, so its
   * summary is rebuilt from the current form values each time, never from a copy taken earlier.
   */
  readonly formChanges = toSignal(
    merge(
      this.identity.valueChanges,
      this.personal.valueChanges,
      this.contact.valueChanges,
      this.guardians.valueChanges,
      this.coverage.valueChanges,
      this.consent.valueChanges,
    ).pipe(scan((n) => n + 1, 0)),
    { initialValue: 0 },
  );

  /** Raw values as signals, for the templates. */
  readonly identityValue = toSignal(
    this.identity.valueChanges.pipe(map(() => this.identity.getRawValue())),
    { initialValue: this.identity.getRawValue() },
  );
  readonly personalValue = toSignal(
    this.personal.valueChanges.pipe(map(() => this.personal.getRawValue())),
    { initialValue: this.personal.getRawValue() },
  );

  readonly choice = computed(() => this.identityValue().choice);

  /** Gender and DOB come from a valid National ID and are locked (PAT-D7). */
  readonly fromNationalId = computed(() => {
    const id = this.identityValue();
    if (id.choice !== 'NATIONAL_ID') {
      return null;
    }
    const check = parseNationalId(id.nationalId, this.today());
    return check.ok ? check.facts : null;
  });

  /** Under 18 by the date of birth; a child without ID counts as a minor until a DOB says otherwise. */
  readonly isMinor = computed(() => {
    const dob = this.fromNationalId()?.dateOfBirth ?? this.personalValue().dateOfBirth;
    return dob ? isMinor(dob, this.today()) : this.choice() === 'NO_ID_MINOR';
  });

  /** Marital status and occupation are not asked for a minor or a child without ID. */
  readonly hideAdultFields = computed(() => this.isMinor() || this.choice() === 'NO_ID_MINOR');

  readonly steps = computed<RegisterStepKey[]>(() => [
    'identity',
    'personal',
    'contact',
    ...(this.isMinor() ? (['guardians'] as const) : []),
    'coverage',
    'consent',
    'review',
  ]);

  constructor() {
    this.personal.controls.nameEn.valueChanges.subscribe((value) => {
      if (value !== this.nameEnSuggestion) {
        this.nameEnSuggested.set(false);
      }
    });
    const centers = this.auth.centerIds();
    if (centers.length === 1) {
      this.identity.controls.centerId.setValue(centers[0]);
    }
    this.applyChoice();
    this.identity.controls.choice.valueChanges.subscribe(() => this.applyChoice());
    this.identity.controls.nationalId.valueChanges.subscribe(() => this.applyNationalId());
    merge(this.identity.valueChanges, this.personal.valueChanges).subscribe(() => {
      this.personal.controls.dateOfBirth.updateValueAndValidity({ emitEvent: false });
      this.guardians.updateValueAndValidity({ emitEvent: false });
      this.clearAdultOnlyFields();
    });
  }

  /** The English name shown is the server's suggestion, not typed. */
  readonly nameEnSuggested = signal(false);
  private nameEnSuggestion: string | null = null;

  /**
   * Suggests the English name from a valid Arabic one (server's local dictionary), only while the
   * English name is empty or still an automatic suggestion: typed text is never replaced. An answer
   * that comes after the Arabic name changed is dropped; a failed call leaves the field as it is.
   */
  suggestEnglish(): void {
    const { nameAr, nameEn } = this.personal.controls;
    const arabic = collapse(nameAr.value);
    const replaceable = () => !collapse(nameEn.value) || this.nameEnSuggested();
    if (!arabic || arabicNameValidator(nameAr) || !replaceable()) {
      return;
    }
    this.patientsApi
      .transliterate(arabic)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (english) => {
          if (english && collapse(nameAr.value) === arabic && replaceable()) {
            this.nameEnSuggestion = english;
            nameEn.setValue(english);
            this.nameEnSuggested.set(true);
          }
        },
        error: () => undefined, // the receptionist types it
      });
  }

  /** The form was filled from a desk ID scan (LLD-PAT-01 §4.3): registered via DESK_SCAN. */
  readonly scanned = signal(false);
  /** Active payers for the Coverage step (null until loaded); the review shows their names. */
  readonly payers = signal<PayerOption[] | null>(null);
  private payersLoading = false;

  /** Scanned fields read with confidence < 0.8, highlighted until the receptionist edits them. */
  readonly lowConfidence = signal<ReadonlySet<IdCardFieldKey>>(new Set());

  /** Card expiry from the scan is in the past: a warning only. */
  readonly cardExpired = computed(() => {
    const expiry = this.identityValue().cardExpiry;
    return this.scanned() && !!expiry && expiry < this.today();
  });

  isLow(field: IdCardFieldKey): boolean {
    return this.lowConfidence().has(field);
  }

  /**
   * Fills the form from the fields read off a National ID. Empty fields leave the form as it is;
   * a field read with low confidence, or that does not fit the form, is highlighted.
   */
  applyScan(fields: IdCardFields): void {
    const low = new Set<IdCardFieldKey>();
    const controls = this.scanControls();
    const read = (key: IdCardFieldKey): string | null => {
      const field = fields[key];
      const value = collapse(field?.value);
      if (value === '') {
        return null;
      }
      if ((field?.confidence ?? 0) < LOW_CONFIDENCE) {
        low.add(key);
      }
      return value;
    };

    const nationalId = read('nationalId');
    if (nationalId !== null) {
      this.identity.controls.choice.setValue('NATIONAL_ID');
      controls.nationalId.setValue(toAsciiDigits(nationalId));
    }
    const expiry = read('cardExpiry');
    if (expiry !== null) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(expiry)) {
        controls.cardExpiry.setValue(expiry);
      } else {
        low.add('cardExpiry');
      }
    }
    // A child's card may print an occupation or marital status: the form has neither for a child.
    const adultOnly = this.hideAdultFields() ? [] : (['occupation'] as const);
    for (const key of ['nameAr', 'address', ...adultOnly] as const) {
      const value = read(key);
      if (value !== null) {
        controls[key].setValue(value);
      }
    }
    const printed = this.hideAdultFields() ? null : read('maritalStatus');
    if (printed !== null) {
      const status = maritalStatusOf(printed);
      if (status) {
        this.personal.controls.maritalStatus.setValue(status);
      } else {
        low.add('maritalStatus');
      }
    }

    this.scanned.set(true);
    this.lowConfidence.set(low);
    if (fields.nameAr && collapse(fields.nameAr.value)) {
      this.suggestEnglish();
    }
    // Editing a highlighted field clears its highlight.
    for (const key of low) {
      controls[key].valueChanges.pipe(take(1)).subscribe(() => {
        const next = new Set(this.lowConfidence());
        next.delete(key);
        this.lowConfidence.set(next);
      });
    }
  }

  private scanControls(): Record<IdCardFieldKey, AbstractControl> {
    return {
      nameAr: this.personal.controls.nameAr,
      nationalId: this.identity.controls.nationalId,
      address: this.contact.controls.address,
      occupation: this.personal.controls.occupation,
      maritalStatus: this.personal.controls.maritalStatus,
      cardExpiry: this.identity.controls.cardExpiry,
    } satisfies Record<(typeof ID_CARD_FIELDS)[number], AbstractControl>;
  }

  /** Name, mobile and center of the Provisional patient being completed. */
  prefill(prefill: ProvisionalPrefill): void {
    this.personal.patchValue({ nameAr: prefill.nameAr ?? '', nameEn: prefill.nameEn ?? '' });
    this.contact.patchValue({ mobile: toNationalPhone(prefill.mobile) });
    if (prefill.centerId && this.auth.centerIds().includes(prefill.centerId)) {
      this.identity.controls.centerId.setValue(prefill.centerId);
    }
  }

  addEmergencyContact(): void {
    const group: ContactGroup = new FormGroup({
      name: text([requiredIfAnyFilled, Validators.maxLength(150)]),
      relationship: text([requiredIfAnyFilled, Validators.maxLength(50)]),
      mobile: text([requiredIfAnyFilled, egyptianMobileValidator]),
    });
    // Filling one field makes the others required (and emptying all of them, none).
    group.valueChanges.subscribe(() => {
      for (const control of Object.values(group.controls)) {
        control.updateValueAndValidity({ emitEvent: false });
      }
    });
    this.contact.controls.emergencyContacts.push(group);
  }

  addGuardian(): void {
    const group: GuardianGroup = new FormGroup({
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
    const passportOnly = () => {
      const passport = group.controls.idType.value === 'PASSPORT';
      for (const c of [group.controls.idCountry, group.controls.dateOfBirth]) {
        if (passport) {
          c.enable({ emitEvent: false });
        } else {
          c.disable({ emitEvent: false });
        }
      }
      group.controls.idNumber.updateValueAndValidity({ emitEvent: false });
    };
    passportOnly();
    group.controls.idType.valueChanges.subscribe(passportOnly);
    group.controls.relationship.valueChanges.subscribe(() =>
      group.controls.relationshipNote.updateValueAndValidity(),
    );
    this.guardians.push(group);
  }

  /** GET …/reference/payers once; a failure shows the usual error toast and keeps null. */
  loadPayers(): void {
    if (this.payers() !== null || this.payersLoading) {
      return;
    }
    this.payersLoading = true;
    this.patientsApi
      .payers()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.payersLoading = false;
          this.payers.set(list ?? []);
        },
        error: () => {
          this.payersLoading = false;
        },
      });
  }

  /** The payer's name in the interface language, or null when it is not in the list. */
  payerName(payerId: string, ar: boolean): string | null {
    const payer = this.payers()?.find((p) => p.code === payerId);
    return payer ? (ar ? payer.nameAr : payer.nameEn) || payer.nameAr || payer.nameEn : null;
  }

  addCoverage(): void {
    this.coverage.controls.coverages.push(
      new FormGroup({
        payerId: text([Validators.required, Validators.pattern(UUID)]),
        memberNo: text([Validators.required, Validators.maxLength(50)]),
        policyNo: text([Validators.maxLength(50)]),
        planName: text([Validators.maxLength(100)]),
        validUntil: text(),
      }),
    );
  }

  /** Marks a step touched and says whether it may be left. */
  validate(step: RegisterStepKey): boolean {
    const control = this.control(step);
    if (!control) {
      return true;
    }
    control.markAllAsTouched();
    control.updateValueAndValidity();
    return control.valid;
  }

  control(step: RegisterStepKey): AbstractControl | null {
    switch (step) {
      case 'identity':
        return this.identity;
      case 'personal':
        return this.personal;
      case 'contact':
        return this.contact;
      case 'guardians':
        return this.guardians;
      case 'coverage':
        return this.coverage;
      case 'consent':
        return this.consent;
      default:
        return null;
    }
  }

  /** The step that holds a server field path (e.g. `guardians[0].idNumber`). */
  stepOf(field: string): RegisterStepKey | null {
    const root = field.split(/[.[]/)[0];
    const owners: Record<string, RegisterStepKey> = {
      centerId: 'identity',
      identity: 'identity',
      nationality: 'identity',
      nameAr: 'personal',
      nameEn: 'personal',
      gender: 'personal',
      dateOfBirth: 'personal',
      maritalStatus: 'personal',
      occupation: 'personal',
      mobile: 'contact',
      address: 'contact',
      emergencyContacts: 'contact',
      guardians: 'guardians',
      coverages: 'coverage',
      referralSourceId: 'coverage',
      consents: 'consent',
    };
    const step = owners[root] ?? null;
    return step && this.steps().includes(step) ? step : null;
  }

  /** The POST /api/v1/patients body. */
  toRequest(
    extra: Pick<RegisterRequest, 'linkToExisting' | 'differentChild'> = {},
  ): RegisterRequest {
    const id = this.identity.getRawValue();
    const p = this.personal.getRawValue();
    const c = this.contact.getRawValue();
    const minor = this.isMinor();
    const adultFields = !this.hideAdultFields();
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
    const body: RegisterRequest = {
      centerId: id.centerId,
      identity: compact({ kind, number, cardExpiry: opt(id.cardExpiry) }),
      nameAr: collapse(p.nameAr),
      nameEn: opt(p.nameEn),
      gender: derived ? undefined : (p.gender as Gender),
      dateOfBirth: derived ? undefined : p.dateOfBirth,
      nationality: derived ? EGYPT : id.nationality,
      maritalStatus: adultFields ? p.maritalStatus || undefined : undefined,
      occupation: adultFields ? opt(p.occupation) : undefined,
      mobile: toNationalPhone(c.mobile),
      address: compact({
        governorateCode: c.governorateCode,
        city: opt(c.city),
        address: opt(c.address),
      }),
      emergencyContacts: c.emergencyContacts
        .filter((e) => !isBlankContact(e))
        .map((e) => ({
          name: collapse(e.name),
          relationship: collapse(e.relationship),
          mobile: toNationalPhone(e.mobile),
        })),
      coverages: this.coverage.getRawValue().coverages.map((v, i) =>
        compact({
          payerId: v.payerId.trim(),
          memberNo: collapse(v.memberNo),
          policyNo: opt(v.policyNo),
          planName: opt(v.planName),
          validUntil: opt(v.validUntil),
          primary: i === 0,
        }),
      ),
      consents: [
        { type: 'DATA_PROCESSING', granted: true, textVersion: CONSENT_TEXT_VERSION },
        ...(this.consent.controls.idImageStorage.value
          ? [
              {
                type: 'ID_IMAGE_STORAGE' as const,
                granted: true,
                textVersion: CONSENT_TEXT_VERSION,
              },
            ]
          : []),
      ],
      registeredVia: this.scanned() ? 'DESK_SCAN' : 'DESK_FORM',
      provisionalPatientId: this.provisionalId() ?? undefined,
      guardians: minor ? this.guardians.getRawValue().map((g, i) => this.guardianInput(g, i)) : [],
      ...extra,
    };
    return compact(body);
  }

  /** A guardian as POST /patients/{id}/guardians takes it. */
  guardianInput(g: GuardianGroup['value'], index: number): GuardianInput {
    const passport = g.idType === 'PASSPORT';
    return compact({
      relationship: g.relationship as GuardianRelationship,
      relationshipNote: opt(g.relationshipNote),
      nameAr: collapse(g.nameAr),
      nameEn: opt(g.nameEn),
      mobile: toNationalPhone(g.mobile),
      idType: g.idType ?? 'NATIONAL_ID',
      idNumber: passport ? normalizePassport(g.idNumber) : toAsciiDigits(g.idNumber),
      idCountry: passport ? opt(g.idCountry)?.toUpperCase() : undefined,
      dateOfBirth: passport ? opt(g.dateOfBirth) : undefined,
      primary: index === 0,
    });
  }

  /** isMinor() once it exists: the form arrays validate while the fields are still being built. */
  private minorNow(): boolean {
    return (this.isMinor as (() => boolean) | undefined)?.() ?? false;
  }

  /** Marital status and occupation are hidden for a child (LLD-PAT-01 §4.4): their values go. */
  private clearAdultOnlyFields(): void {
    const hidden = (this.hideAdultFields as (() => boolean) | undefined)?.() ?? false;
    if (!hidden) {
      return;
    }
    const { maritalStatus, occupation } = this.personal.controls;
    if (maritalStatus.value !== '') {
      maritalStatus.setValue('');
    }
    if (occupation.value !== '') {
      occupation.setValue('');
    }
  }

  private applyChoice(): void {
    const c = this.identity.controls;
    const choice = c.choice.value;
    const toggle = (control: AbstractControl, on: boolean) =>
      on ? control.enable({ emitEvent: false }) : control.disable({ emitEvent: false });
    toggle(c.nationalId, choice === 'NATIONAL_ID');
    toggle(c.passportNumber, choice === 'PASSPORT');
    toggle(c.nationality, choice !== 'NATIONAL_ID');
    toggle(c.cardExpiry, choice !== 'NO_ID_MINOR');
    if (choice === 'NO_ID_MINOR' && !c.nationality.value) {
      c.nationality.setValue(EGYPT, { emitEvent: false });
    }
    if (choice === 'PASSPORT' && c.nationality.value === EGYPT) {
      c.nationality.setValue('', { emitEvent: false });
    }
    c.nationality.updateValueAndValidity({ emitEvent: false });
    this.applyNationalId();
    this.identity.updateValueAndValidity();
  }

  /** Locks gender and DOB to a valid National ID; unlocks (and clears) them otherwise. */
  private applyNationalId(): void {
    const { gender, dateOfBirth } = this.personal.controls;
    const choice = this.identity.controls.choice.value;
    const check =
      choice === 'NATIONAL_ID'
        ? parseNationalId(this.identity.controls.nationalId.value, this.today())
        : null;
    if (check?.ok) {
      gender.setValue(check.facts.gender);
      dateOfBirth.setValue(check.facts.dateOfBirth);
      gender.disable();
      dateOfBirth.disable();
    } else if (gender.disabled) {
      gender.enable();
      dateOfBirth.enable();
      gender.setValue('');
      dateOfBirth.setValue('');
    }
  }

  private nationalityError(control: AbstractControl): ValidationErrors | null {
    const value = control.value as string;
    if (sibling(control, 'choice') === 'PASSPORT' && value === EGYPT) {
      return { 'patient.passport-nationality-required': true };
    }
    return null;
  }

  /** A child without ID must be under 18 (identity-kind-mismatch). */
  private kindMismatch(control: AbstractControl): ValidationErrors | null {
    const value = control.value as string;
    return value &&
      this.identity.controls.choice.value === 'NO_ID_MINOR' &&
      !isMinor(value, this.today())
      ? { 'patient.identity-kind-mismatch': true }
      : null;
  }

  private guardianIdError(control: AbstractControl): ValidationErrors | null {
    const value = (control.value as string) ?? '';
    if (value.trim() === '') {
      return null;
    }
    if (sibling(control, 'idType') === 'PASSPORT') {
      return passportValidator(control);
    }
    const check = parseNationalId(value, this.today());
    if (!check.ok) {
      return { [check.code]: true };
    }
    return isMinor(check.facts.dateOfBirth, this.today())
      ? { 'patient.guardian-not-adult': true }
      : null;
  }

  private guardianDobError(control: AbstractControl): ValidationErrors | null {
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

/** Drops undefined members so the body only carries what was entered. */
function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

/** Marital status as printed on the card (Arabic, male or female form). */
export function maritalStatusOf(printed: string): MaritalStatus | null {
  const text = collapse(printed).replace(/[أإآ]/g, 'ا').replace(/ة$/, 'ه');
  if (/^(اعزب|عزباء|انسه)/.test(text)) {
    return 'SINGLE';
  }
  if (/^متزوج/.test(text)) {
    return 'MARRIED';
  }
  if (/^مطلق/.test(text)) {
    return 'DIVORCED';
  }
  if (/^ارمل/.test(text)) {
    return 'WIDOWED';
  }
  return null;
}
