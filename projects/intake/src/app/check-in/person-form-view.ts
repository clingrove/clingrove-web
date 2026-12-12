import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgSelect,
  ClgSelectOption,
  FormErrorsService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { ReferenceOption } from './intake-api';
import { GUARDIAN_RELATIONSHIPS, IdentityChoice, MARITAL_STATUSES, Who } from './intake.models';
import { IntakeStore } from './intake.store';
import { PersonForm } from './person-form';
import { arabicNameValidator, collapse } from './rules';

/** Server field paths bound to a field of this form (others are listed at the top). */
const BOUND_FIELDS = [
  'identity.number',
  'identity.kind',
  'nameAr',
  'nameEn',
  'gender',
  'dateOfBirth',
  'nationality',
  'maritalStatus',
  'occupation',
  'mobile',
  'address.governorateCode',
  'address.city',
  'address.address',
  'emergencyContacts[0].name',
  'emergencyContacts[0].relationship',
  'emergencyContacts[0].mobile',
  'guardians[0].relationship',
  'guardians[0].relationshipNote',
  'guardians[0].nameAr',
  'guardians[0].nameEn',
  'guardians[0].mobile',
  'guardians[0].idNumber',
  'guardians[0].idCountry',
  'guardians[0].dateOfBirth',
  'coverages[0].payerId',
  'coverages[0].memberNo',
  'referralSourceId',
];

/**
 * One person's typed form (LLD-PAT-02 §5): no camera, no lookups — nothing is checked against
 * other records before submit. Server field errors come back as `patients[i].<field>`.
 */
@Component({
  selector: 'app-person-form',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgInput,
    ClgSelect,
    ClgPhoneInput,
    ClgControlErrorPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = person();
    @let f = field();
    @if (otherErrors().length) {
      <ul
        class="rounded-md border-s-4 border-danger-600 bg-danger-50 px-3 py-2 text-sm text-danger-700"
        role="alert"
        data-testid="person-errors"
      >
        @for (message of otherErrors(); track $index) {
          <li>{{ message }}</li>
        }
      </ul>
    }

    <section class="flex flex-col gap-3" [formGroup]="p.identity">
      <h2 class="font-semibold text-forest-800">{{ 'intake.form.identity' | transloco }}</h2>
      <clg-select
        labelKey="intake.form.idType"
        data-testid="id-type"
        [options]="idChoices()"
        [field]="f + 'identity.kind'"
        formControlName="choice"
      />
      @switch (p.choice()) {
        @case ('NATIONAL_ID') {
          <clg-input
            labelKey="intake.form.nationalId"
            data-testid="national-id"
            dir="ltr"
            inputmode="numeric"
            [field]="f + 'identity.number'"
            [error]="p.identity.controls.nationalId | clgControlError"
            formControlName="nationalId"
          />
        }
        @case ('PASSPORT') {
          <clg-input
            labelKey="intake.form.passport"
            data-testid="passport"
            dir="ltr"
            [field]="f + 'identity.number'"
            [error]="p.identity.controls.passportNumber | clgControlError"
            formControlName="passportNumber"
          />
        }
        @case ('NO_ID_MINOR') {
          <p class="text-sm text-ink-600">{{ 'intake.form.noIdHint' | transloco }}</p>
        }
      }
      @if (p.choice() !== 'NATIONAL_ID') {
        <clg-select
          labelKey="intake.form.nationality"
          placeholderKey="intake.form.choose"
          data-testid="nationality"
          [options]="options(references().nationalities)"
          [field]="f + 'nationality'"
          [error]="p.identity.controls.nationality | clgControlError"
          formControlName="nationality"
        />
      }
    </section>

    <section class="flex flex-col gap-3" [formGroup]="p.personal">
      <h2 class="font-semibold text-forest-800">{{ 'intake.form.personal' | transloco }}</h2>
      <clg-input
        labelKey="intake.form.nameAr"
        data-testid="name-ar"
        dir="rtl"
        lang="ar"
        [field]="f + 'nameAr'"
        [error]="p.personal.controls.nameAr | clgControlError"
        formControlName="nameAr"
        (focusout)="suggest()"
      />
      <clg-input
        labelKey="intake.form.nameEn"
        data-testid="name-en"
        dir="ltr"
        lang="en"
        [field]="f + 'nameEn'"
        [error]="p.personal.controls.nameEn | clgControlError"
        formControlName="nameEn"
      />
      @if (suggested()) {
        <p class="-mt-2 text-xs text-ink-600" data-testid="name-suggested">
          {{ 'intake.form.suggested' | transloco }}
        </p>
      }
      @if (p.fromNationalId()) {
        <p class="text-xs text-ink-600" data-testid="locked">
          {{ 'intake.form.locked' | transloco }}
        </p>
      }
      <clg-select
        labelKey="intake.form.gender"
        placeholderKey="intake.form.choose"
        data-testid="gender"
        [options]="genders"
        [field]="f + 'gender'"
        [error]="p.personal.controls.gender | clgControlError"
        formControlName="gender"
      />
      <clg-input
        labelKey="intake.form.dateOfBirth"
        data-testid="date-of-birth"
        type="date"
        dir="ltr"
        [field]="f + 'dateOfBirth'"
        [error]="p.personal.controls.dateOfBirth | clgControlError"
        formControlName="dateOfBirth"
      />
      @if (!p.minor()) {
        <clg-select
          labelKey="intake.form.maritalStatus"
          placeholderKey="intake.form.optional"
          data-testid="marital-status"
          [options]="maritalStatuses"
          [field]="f + 'maritalStatus'"
          formControlName="maritalStatus"
        />
        <clg-input
          labelKey="intake.form.occupation"
          data-testid="occupation"
          [field]="f + 'occupation'"
          [error]="p.personal.controls.occupation | clgControlError"
          formControlName="occupation"
        />
      }
    </section>

    <section class="flex flex-col gap-3" [formGroup]="p.contact">
      <h2 class="font-semibold text-forest-800">{{ 'intake.form.contact' | transloco }}</h2>
      <clg-phone-input
        labelKey="intake.form.mobile"
        data-testid="mobile"
        [field]="f + 'mobile'"
        [control]="p.contact.controls.mobile"
      />
      <clg-select
        labelKey="intake.form.governorate"
        placeholderKey="intake.form.choose"
        data-testid="governorate"
        [options]="options(references().governorates)"
        [field]="f + 'address.governorateCode'"
        [error]="p.contact.controls.governorateCode | clgControlError"
        formControlName="governorateCode"
      />
      <clg-input
        labelKey="intake.form.city"
        data-testid="city"
        [field]="f + 'address.city'"
        [error]="p.contact.controls.city | clgControlError"
        formControlName="city"
      />
      <clg-input
        labelKey="intake.form.address"
        data-testid="address"
        [field]="f + 'address.address'"
        [error]="p.contact.controls.address | clgControlError"
        formControlName="address"
      />
    </section>

    @if (p.minor()) {
      <section
        class="flex flex-col gap-3 rounded-lg border border-ink-200 bg-surface p-3"
        data-testid="guardian"
        [formGroup]="p.guardian"
      >
        <h2 class="font-semibold text-forest-800">{{ 'intake.form.guardian' | transloco }}</h2>
        <p class="text-xs text-ink-600">{{ 'intake.form.guardianHint' | transloco }}</p>
        <clg-select
          labelKey="intake.form.relationship"
          placeholderKey="intake.form.choose"
          data-testid="guardian-relationship"
          [options]="relationships"
          [field]="f + 'guardians[0].relationship'"
          [error]="p.guardian.controls.relationship | clgControlError"
          formControlName="relationship"
        />
        @if (p.guardianNoteShown()) {
          <clg-input
            labelKey="intake.form.relationshipNote"
            data-testid="guardian-relationship-note"
            [field]="f + 'guardians[0].relationshipNote'"
            [error]="p.guardian.controls.relationshipNote | clgControlError"
            formControlName="relationshipNote"
          />
        }
        <clg-input
          labelKey="intake.form.guardianNameAr"
          data-testid="guardian-name-ar"
          dir="rtl"
          lang="ar"
          [field]="f + 'guardians[0].nameAr'"
          [error]="p.guardian.controls.nameAr | clgControlError"
          formControlName="nameAr"
        />
        <clg-phone-input
          labelKey="intake.form.guardianMobile"
          data-testid="guardian-mobile"
          [field]="f + 'guardians[0].mobile'"
          [control]="p.guardian.controls.mobile"
        />
        <clg-select
          labelKey="intake.form.guardianIdType"
          data-testid="guardian-id-type"
          [options]="guardianIdTypes"
          formControlName="idType"
        />
        <clg-input
          [labelKey]="p.guardianPassport() ? 'intake.form.passport' : 'intake.form.nationalId'"
          data-testid="guardian-id-number"
          dir="ltr"
          [inputmode]="p.guardianPassport() ? null : 'numeric'"
          [field]="f + 'guardians[0].idNumber'"
          [error]="p.guardian.controls.idNumber | clgControlError"
          formControlName="idNumber"
        />
        @if (p.guardianPassport()) {
          <clg-select
            labelKey="intake.form.guardianIdCountry"
            placeholderKey="intake.form.choose"
            data-testid="guardian-id-country"
            [options]="options(references().nationalities)"
            [field]="f + 'guardians[0].idCountry'"
            [error]="p.guardian.controls.idCountry | clgControlError"
            formControlName="idCountry"
          />
          <clg-input
            labelKey="intake.form.guardianDateOfBirth"
            data-testid="guardian-date-of-birth"
            type="date"
            dir="ltr"
            [field]="f + 'guardians[0].dateOfBirth'"
            [error]="p.guardian.controls.dateOfBirth | clgControlError"
            formControlName="dateOfBirth"
          />
        }
      </section>
    } @else {
      <section class="flex flex-col gap-3" data-testid="emergency" [formGroup]="p.emergency">
        <h2 class="font-semibold text-forest-800">{{ 'intake.form.emergency' | transloco }}</h2>
        <clg-input
          labelKey="intake.form.emergencyName"
          data-testid="emergency-name"
          [field]="f + 'emergencyContacts[0].name'"
          [error]="p.emergency.controls.name | clgControlError"
          formControlName="name"
        />
        <clg-input
          labelKey="intake.form.emergencyRelationship"
          data-testid="emergency-relationship"
          [field]="f + 'emergencyContacts[0].relationship'"
          [error]="p.emergency.controls.relationship | clgControlError"
          formControlName="relationship"
        />
        <clg-phone-input
          labelKey="intake.form.emergencyMobile"
          data-testid="emergency-mobile"
          [field]="f + 'emergencyContacts[0].mobile'"
          [control]="p.emergency.controls.mobile"
        />
      </section>
    }

    <section class="flex flex-col gap-3" [formGroup]="p.extra">
      <h2 class="font-semibold text-forest-800">{{ 'intake.form.more' | transloco }}</h2>
      @if (references()['referral-sources'].length) {
        <clg-select
          labelKey="intake.form.referralSource"
          placeholderKey="intake.form.optional"
          data-testid="referral-source"
          [options]="options(references()['referral-sources'])"
          [field]="f + 'referralSourceId'"
          formControlName="referralSourceId"
        />
      }
      @if (references().payers.length) {
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" data-testid="has-insurance" formControlName="hasInsurance" />
          {{ 'intake.form.hasInsurance' | transloco }}
        </label>
        @if (p.hasInsurance()) {
          <clg-select
            labelKey="intake.form.payer"
            placeholderKey="intake.form.choose"
            data-testid="payer"
            [options]="options(references().payers)"
            [field]="f + 'coverages[0].payerId'"
            [error]="p.extra.controls.payerId | clgControlError"
            formControlName="payerId"
          />
          <clg-input
            labelKey="intake.form.memberNo"
            data-testid="member-no"
            dir="ltr"
            [field]="f + 'coverages[0].memberNo'"
            [error]="p.extra.controls.memberNo | clgControlError"
            formControlName="memberNo"
          />
        }
      }
    </section>
  `,
  host: { class: 'flex flex-col gap-6' },
})
export class PersonFormView {
  private readonly store = inject(IntakeStore);
  private readonly language = inject(LanguageService);
  private readonly formErrors = inject(FormErrorsService);

  readonly person = input.required<PersonForm>();
  /** Position in the submission, for the server's field errors. */
  readonly index = input.required<number>();
  readonly who = input.required<Who>();

  protected readonly references = this.store.references;
  protected readonly field = computed(() => `patients[${this.index()}].`);

  protected readonly idChoices = computed<ClgSelectOption[]>(() => {
    const choices: IdentityChoice[] =
      this.who() === 'CHILDREN'
        ? ['NATIONAL_ID', 'PASSPORT', 'NO_ID_MINOR']
        : ['NATIONAL_ID', 'PASSPORT'];
    return choices.map((value) => ({ value, labelKey: `intake.form.choices.${value}` }));
  });
  protected readonly genders: ClgSelectOption[] = ['MALE', 'FEMALE'].map((value) => ({
    value,
    labelKey: `intake.form.genders.${value}`,
  }));
  protected readonly maritalStatuses: ClgSelectOption[] = MARITAL_STATUSES.map((value) => ({
    value,
    labelKey: `intake.form.marital.${value}`,
  }));
  protected readonly relationships: ClgSelectOption[] = GUARDIAN_RELATIONSHIPS.map((value) => ({
    value,
    labelKey: `intake.form.relationships.${value}`,
  }));
  protected readonly guardianIdTypes: ClgSelectOption[] = ['NATIONAL_ID', 'PASSPORT'].map(
    (value) => ({ value, labelKey: `intake.form.choices.${value}` }),
  );

  /** The English name is still the server's suggestion for the Arabic one. */
  protected readonly suggested = computed(() => {
    const p = this.person();
    const s = p.suggestion();
    p.choice(); // follows the form's changes
    return !!s && s.nameEn === p.personal.controls.nameEn.value;
  });

  /** This person's server errors that no field of the form shows (e.g. a list-level rule). */
  protected readonly otherErrors = computed(() => {
    const prefix = this.field();
    return Object.entries(this.formErrors.errors())
      .filter(([key]) => key.startsWith(prefix) && !BOUND_FIELDS.includes(key.slice(prefix.length)))
      .map(([, message]) => message);
  });

  protected options(list: readonly ReferenceOption[]): ClgSelectOption[] {
    const ar = this.language.language() === 'ar';
    return list.map((o) => ({ value: o.code, label: ar ? o.nameAr : o.nameEn }));
  }

  /** English name suggestion once the Arabic name is complete, unless the patient typed one. */
  protected async suggest(): Promise<void> {
    const p = this.person();
    const nameAr = p.personal.controls.nameAr;
    const nameEn = p.personal.controls.nameEn;
    const value = collapse(nameAr.value);
    const previous = p.suggestion();
    const untouched = nameEn.value === '' || nameEn.value === previous?.nameEn;
    if (value === '' || arabicNameValidator(nameAr) || !untouched || previous?.nameAr === value) {
      return;
    }
    const suggestion = await this.store.suggestName(value);
    if (
      suggestion &&
      collapse(nameAr.value) === value &&
      (nameEn.value === '' || nameEn.value === previous?.nameEn)
    ) {
      p.suggestion.set({ nameAr: value, nameEn: suggestion });
      nameEn.setValue(suggestion);
    }
  }
}
