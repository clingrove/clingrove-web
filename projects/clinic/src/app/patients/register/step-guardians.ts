import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBadge,
  ClgButton,
  ClgControlErrorPipe,
  ClgInput,
  ClgPhoneInput,
  ClgSectionCard,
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
    ClgBadge,
    ClgSectionCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-4">
      @for (guardian of store.guardians.controls; track guardian; let i = $index) {
        @let g = guardian.controls;
        @let path = 'guardians[' + i + '].';
        <clg-section-card
          titleKey="patients.register.guardians.guardian"
          data-testid="guardian"
          [titleParams]="{ n: i + 1 }"
        >
          <ng-container clgSectionCardActions>
            @if (i === 0) {
              <clg-badge tone="success">{{
                'patients.register.guardians.primary' | transloco
              }}</clg-badge>
            }
            <button
              clgButton
              variant="danger-ghost"
              type="button"
              data-testid="remove-guardian"
              (click)="store.guardians.removeAt(i)"
            >
              <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  fill-rule="evenodd"
                  d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z"
                  clip-rule="evenodd"
                />
              </svg>
              {{ 'patients.register.remove' | transloco }}
            </button>
          </ng-container>
          <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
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
        </clg-section-card>
      }
      @if (store.guardians | clgControlError; as message) {
        <p
          class="flex items-start gap-1.5 text-sm text-danger-700"
          role="alert"
          data-testid="guardians-error"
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
      @if (store.guardians.length < 5) {
        <div>
          <button clgButton type="button" data-testid="add-guardian" (click)="store.addGuardian()">
            <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path
                d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z"
              />
            </svg>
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
