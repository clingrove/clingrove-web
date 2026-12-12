import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgButton,
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgSelect,
  ClgSelectOption,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { NATIONALITIES } from './reference';
import { GUARDIAN_RELATIONSHIPS } from './register.models';
import { RegisterStore } from './register.store';

/**
 * Step 4 — Guardians, only for a minor (LLD-PAT-01 §6.3): at least one adult guardian; the first
 * is the primary one and gives the consent. A guardian's ID is never a duplicate key.
 */
@Component({
  selector: 'app-step-guardians',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgButton,
    ClgControlErrorPipe,
    ClgInput,
    ClgPhoneInput,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-4">
      @for (guardian of store.guardians.controls; track guardian; let i = $index) {
        @let g = guardian.controls;
        @let path = 'guardians[' + i + '].';
        <section
          class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
          data-testid="guardian"
        >
          <header class="flex items-center gap-2">
            <h3 class="flex-1 text-lg leading-snug">
              {{ 'patients.register.guardians.guardian' | transloco: { n: i + 1 } }}
              @if (i === 0) {
                <span class="text-sm text-ink-600">
                  · {{ 'patients.register.guardians.primary' | transloco }}
                </span>
              }
            </h3>
            <button
              clgButton
              variant="ghost"
              type="button"
              data-testid="remove-guardian"
              (click)="store.guardians.removeAt(i)"
            >
              {{ 'patients.register.remove' | transloco }}
            </button>
          </header>
          <div class="grid gap-4 sm:grid-cols-2">
            <clg-select
              labelKey="patients.register.guardians.relationship"
              placeholderKey="patients.register.choose"
              [field]="path + 'relationship'"
              [options]="relationshipOptions"
              [formControl]="g.relationship"
              [error]="g.relationship | clgControlError"
            />
            @if (g.relationship.value === 'OTHER') {
              <clg-input
                labelKey="patients.register.guardians.relationshipNote"
                [field]="path + 'relationshipNote'"
                [formControl]="g.relationshipNote"
                [error]="g.relationshipNote | clgControlError"
              />
            }
            <clg-input
              labelKey="patients.fields.nameAr"
              dir="rtl"
              lang="ar"
              [field]="path + 'nameAr'"
              [formControl]="g.nameAr"
              [error]="g.nameAr | clgControlError"
            />
            <clg-input
              labelKey="patients.fields.nameEnOptional"
              dir="ltr"
              lang="en"
              [field]="path + 'nameEn'"
              [formControl]="g.nameEn"
              [error]="g.nameEn | clgControlError"
            />
            <clg-phone-input
              labelKey="patients.fields.mobile"
              [field]="path + 'mobile'"
              [control]="g.mobile"
            />
            <clg-select
              labelKey="patients.register.guardians.idType"
              [field]="path + 'idType'"
              [options]="idTypeOptions"
              [formControl]="g.idType"
            />
            <clg-input
              dir="ltr"
              [labelKey]="
                g.idType.value === 'PASSPORT'
                  ? 'patients.fields.passportNumber'
                  : 'patients.fields.nationalId'
              "
              [field]="path + 'idNumber'"
              [formControl]="g.idNumber"
              [error]="g.idNumber | clgControlError"
            />
            @if (g.idType.value === 'PASSPORT') {
              <clg-select
                labelKey="patients.register.identity.nationality"
                placeholderKey="patients.register.choose"
                [field]="path + 'idCountry'"
                [options]="nationalityOptions()"
                [formControl]="g.idCountry"
                [error]="g.idCountry | clgControlError"
              />
              <clg-input
                type="date"
                labelKey="patients.register.personal.dateOfBirth"
                [field]="path + 'dateOfBirth'"
                [formControl]="g.dateOfBirth"
                [error]="g.dateOfBirth | clgControlError"
              />
            }
          </div>
        </section>
      }
      @if (store.guardians | clgControlError; as message) {
        <p class="text-sm text-danger-700" role="alert" data-testid="guardians-error">
          {{ message }}
        </p>
      }
      @if (store.guardians.length < 5) {
        <div>
          <button clgButton type="button" data-testid="add-guardian" (click)="store.addGuardian()">
            {{ 'patients.register.guardians.add' | transloco }}
          </button>
        </div>
      }
    </div>
  `,
})
export class StepGuardians {
  protected readonly store = inject(RegisterStore);
  private readonly language = inject(LanguageService);

  protected readonly relationshipOptions: readonly ClgSelectOption[] = GUARDIAN_RELATIONSHIPS.map(
    (r) => ({ value: r, labelKey: `patients.register.relationship.${r}` }),
  );
  protected readonly idTypeOptions: readonly ClgSelectOption[] = [
    { value: 'NATIONAL_ID', labelKey: 'patients.fields.nationalId' },
    { value: 'PASSPORT', labelKey: 'patients.fields.passportNumber' },
  ];
  protected readonly nationalityOptions = computed<ClgSelectOption[]>(() => {
    const ar = this.language.language() === 'ar';
    return NATIONALITIES.map((n) => ({ value: n.code, label: ar ? n.nameAr : n.nameEn }));
  });

  constructor() {
    // A minor needs a guardian: start with one empty card.
    if (this.store.guardians.length === 0) {
      this.store.addGuardian();
    }
  }

  validate(): boolean {
    return this.store.validate('guardians');
  }
}
