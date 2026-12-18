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
      <div
        class="flex items-start gap-2 rounded-md border border-danger-100 bg-danger-50 px-3 py-2 text-sm text-danger-700"
        role="alert"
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
        <ul class="flex flex-col gap-1" data-testid="person-errors">
          @for (message of otherErrors(); track $index) {
            <li>{{ message }}</li>
          }
        </ul>
      </div>
    }

    <section
      class="flex flex-col gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
      [formGroup]="p.identity"
    >
      <h2 class="flex items-center gap-2 font-semibold text-forest-800">
        <svg
          class="size-5 shrink-0 text-forest-700"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M3 6.75A1.75 1.75 0 0 1 4.75 5h14.5A1.75 1.75 0 0 1 21 6.75v10.5A1.75 1.75 0 0 1 19.25 19H4.75A1.75 1.75 0 0 1 3 17.25V6.75ZM6.75 9.5h3.5v4.5h-3.5zM13.5 10h4M13.5 13.5h3"
          />
        </svg>
        {{ 'intake.form.identity' | transloco }}
      </h2>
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
          <p class="flex items-start gap-2 text-sm text-ink-600">
            <svg
              class="mt-0.5 size-4 shrink-0 text-ink-500"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fill-rule="evenodd"
                d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z"
                clip-rule="evenodd"
              />
            </svg>
            <span>{{ 'intake.form.noIdHint' | transloco }}</span>
          </p>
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

    <section
      class="flex flex-col gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
      [formGroup]="p.personal"
    >
      <h2 class="flex items-center gap-2 font-semibold text-forest-800">
        <svg
          class="size-5 shrink-0 text-forest-700"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M15.75 7.5a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.5 20.25a7.5 7.5 0 0 1 15 0"
          />
        </svg>
        {{ 'intake.form.personal' | transloco }}
      </h2>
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
        <p class="-mt-1 flex items-start gap-2 text-sm text-ink-600" data-testid="name-suggested">
          <svg
            class="mt-0.5 size-4 shrink-0 text-ink-500"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              d="M10 1.5l1.6 4.4 4.4 1.6-4.4 1.6L10 13.5l-1.6-4.4L4 7.5l4.4-1.6L10 1.5ZM15.5 12l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"
            />
          </svg>
          <span>{{ 'intake.form.suggested' | transloco }}</span>
        </p>
      }
      @if (p.fromNationalId()) {
        <p class="flex items-start gap-2 text-sm text-ink-600" data-testid="locked">
          <svg
            class="mt-0.5 size-4 shrink-0 text-ink-500"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M10 1a4.5 4.5 0 0 0-4.5 4.5V9H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-.5V5.5A4.5 4.5 0 0 0 10 1Zm3 8V5.5a3 3 0 1 0-6 0V9h6Z"
              clip-rule="evenodd"
            />
          </svg>
          <span>{{ 'intake.form.locked' | transloco }}</span>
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
      @if (!p.hideAdultFields()) {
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

    <section
      class="flex flex-col gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
      [formGroup]="p.contact"
    >
      <h2 class="flex items-center gap-2 font-semibold text-forest-800">
        <svg
          class="size-5 shrink-0 text-forest-700"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M12 21s-6.75-5.4-6.75-11.25a6.75 6.75 0 0 1 13.5 0C18.75 15.6 12 21 12 21ZM12 12.25a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"
          />
        </svg>
        {{ 'intake.form.contact' | transloco }}
      </h2>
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
        class="flex flex-col gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
        data-testid="guardian"
        [formGroup]="p.guardian"
      >
        <h2 class="flex items-center gap-2 font-semibold text-forest-800">
          <svg
            class="size-5 shrink-0 text-forest-700"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M12 3 4.5 6v5.25c0 4.5 3.2 8.2 7.5 9.75 4.3-1.55 7.5-5.25 7.5-9.75V6L12 3ZM9 12l2.25 2.25L15 10.5"
            />
          </svg>
          {{ 'intake.form.guardian' | transloco }}
        </h2>
        <p class="flex items-start gap-2 text-sm text-ink-600">
          <svg
            class="mt-0.5 size-4 shrink-0 text-ink-500"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z"
              clip-rule="evenodd"
            />
          </svg>
          <span>{{ 'intake.form.guardianHint' | transloco }}</span>
        </p>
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
      <section
        class="flex flex-col gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
        data-testid="emergency"
        [formGroup]="p.emergency"
      >
        <h2 class="flex items-center gap-2 font-semibold text-forest-800">
          <svg
            class="size-5 shrink-0 text-forest-700"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M2.25 6.75c0 8.28 6.72 15 15 15h2.25a1.5 1.5 0 0 0 1.5-1.5v-2.37a1 1 0 0 0-.76-.97l-3.6-.9a1 1 0 0 0-1.04.37l-.8 1.06a12.04 12.04 0 0 1-6.9-6.9l1.06-.8a1 1 0 0 0 .37-1.04l-.9-3.6a1 1 0 0 0-.97-.76H3.75a1.5 1.5 0 0 0-1.5 1.5v.75Z"
            />
          </svg>
          {{ 'intake.form.emergency' | transloco }}
        </h2>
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

    <section
      class="flex flex-col gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
      [formGroup]="p.extra"
    >
      <h2 class="flex items-center gap-2 font-semibold text-forest-800">
        <svg
          class="size-5 shrink-0 text-forest-700"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 8.25v7.5M8.25 12h7.5" />
        </svg>
        {{ 'intake.form.more' | transloco }}
      </h2>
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
        <label
          class="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-ink-200 px-4 py-2 text-ink-900 transition-colors hover:bg-ink-50 has-checked:border-forest-300 has-checked:bg-forest-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700"
        >
          <input
            type="checkbox"
            class="size-5 shrink-0 accent-forest-700 focus-visible:outline-none"
            data-testid="has-insurance"
            formControlName="hasInsurance"
          />
          <span>{{ 'intake.form.hasInsurance' | transloco }}</span>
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
  host: { class: 'flex flex-col gap-4' },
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
