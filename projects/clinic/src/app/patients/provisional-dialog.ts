import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '@clingrove/auth';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgButton,
  ClgControlErrorPipe,
  ClgDialog,
  ClgInput,
  ClgPhoneInput,
  ClgSelect,
  ClgSelectOption,
  ToastService,
  egyptianMobileValidator,
  toNationalPhone,
} from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { AdminErrors } from '../admin/admin-errors';
import { PatientsApi } from './patients-api';
import { ProvisionalRequest } from './patients.models';

/** Closes with the new Provisional's id and mobile (for the page's follow-up search), or nothing. */
export interface ProvisionalDialogResult {
  patientId: string;
  mobile: string;
}

/** Server codes without a field, and the field they belong to (LLD-PAT-01 §3.5). */
const CODE_FIELDS: Readonly<Record<string, string>> = {
  'patient.name-ar-invalid': 'nameAr',
  'patient.name-ar-too-short': 'nameAr',
  'patient.name-en-invalid': 'nameEn',
  'patient.mobile-invalid': 'mobile',
  'patient.center-forbidden': 'centerId',
  'patient.center-unknown': 'centerId',
  'patient.center-inactive': 'centerId',
  'common.center-not-allowed': 'centerId',
};

/** Last characters of a center id, so centers with no name yet can be told apart. */
function shortId(id: string): string {
  return id.replace(/-/g, '').slice(-6);
}

/**
 * "New provisional" (LLD-PAT-01 §3.4, UC-2): a phone booking for someone not found in search:
 * Arabic name (English optional), mobile, and one of the receptionist's centers (token
 * center_ids). With one center it is picked and the select hidden. Center names and the active
 * flag are not readable by receptionists yet; the server refuses inactive or unknown centers.
 */
@Component({
  selector: 'app-provisional-dialog',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgButton,
    ClgControlErrorPipe,
    ClgDialog,
    ClgInput,
    ClgPhoneInput,
    ClgSelect,
    ClgAlert,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="patients.provisional.title">
      <form
        id="provisional-form"
        class="flex flex-col gap-4"
        novalidate
        autocomplete="off"
        [formGroup]="form"
        (ngSubmit)="save()"
      >
        <p class="flex items-start gap-2 text-sm text-ink-600">
          <svg
            class="mt-0.5 size-4 shrink-0 text-forest-700"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M2 3.5A1.5 1.5 0 0 1 3.5 2h1.148a1.5 1.5 0 0 1 1.465 1.175l.513 2.31a1.5 1.5 0 0 1-1.02 1.756l-.97.322a11.04 11.04 0 0 0 6.302 6.302l.322-.97a1.5 1.5 0 0 1 1.756-1.02l2.31.513A1.5 1.5 0 0 1 18 13.852V15a1.5 1.5 0 0 1-1.5 1.5H15c-7.18 0-13-5.82-13-13V3.5Z"
              clip-rule="evenodd"
            />
          </svg>
          <span>{{ 'patients.provisional.intro' | transloco }}</span>
        </p>
        <clg-input
          labelKey="patients.fields.nameAr"
          field="nameAr"
          dir="rtl"
          lang="ar"
          formControlName="nameAr"
          [error]="form.controls.nameAr | clgControlError"
        />
        <clg-input
          labelKey="patients.fields.nameEnOptional"
          field="nameEn"
          dir="ltr"
          lang="en"
          formControlName="nameEn"
          [error]="form.controls.nameEn | clgControlError"
        />
        <clg-phone-input
          labelKey="patients.fields.mobile"
          field="mobile"
          [control]="form.controls.mobile"
        />
        @if (centerOptions().length === 0) {
          <clg-alert tone="warning" data-testid="no-centers">
            {{ 'patients.provisional.noCenters' | transloco }}
          </clg-alert>
        } @else if (centerOptions().length > 1) {
          <clg-select
            labelKey="patients.fields.center"
            placeholderKey="patients.provisional.chooseCenter"
            field="centerId"
            formControlName="centerId"
            data-testid="center-select"
            [options]="centerOptions()"
            [error]="form.controls.centerId | clgControlError"
          />
        }
      </form>
      <ng-container clgDialogActions>
        <button clgButton type="button" data-testid="cancel" (click)="ref.close()">
          {{ 'admin.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          variant="primary"
          type="submit"
          form="provisional-form"
          data-testid="save"
          [disabled]="saving() || centerOptions().length === 0"
        >
          {{
            (saving() ? 'patients.provisional.creating' : 'patients.provisional.save') | transloco
          }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class ProvisionalDialog {
  protected readonly ref = inject<DialogRef<ProvisionalDialogResult>>(DialogRef);
  private readonly api = inject(PatientsApi);
  private readonly auth = inject(AuthService);
  private readonly errors = inject(AdminErrors);
  private readonly toasts = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);

  protected readonly saving = signal(false);

  /** The receptionist's centers, from the token. */
  protected readonly centerOptions = computed<ClgSelectOption[]>(() => {
    const lang = this.language.language(); // re-label on a language switch
    return this.auth.centerIds().map((id, index) => ({
      value: id,
      label: this.transloco.translate(
        'patients.provisional.centerOption',
        { n: index + 1, id: shortId(id) },
        lang,
      ),
    }));
  });

  readonly form = new FormGroup({
    nameAr: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150)],
    }),
    nameEn: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(150)] }),
    mobile: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, egyptianMobileValidator],
    }),
    centerId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  constructor() {
    const centers = this.auth.centerIds();
    if (centers.length === 1) {
      this.form.controls.centerId.setValue(centers[0]);
    }
  }

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) {
      return;
    }
    const value = this.form.getRawValue();
    const body: ProvisionalRequest = {
      nameAr: value.nameAr.trim().replace(/\s+/g, ' '),
      mobile: toNationalPhone(value.mobile),
      centerId: value.centerId,
    };
    const nameEn = value.nameEn.trim().replace(/\s+/g, ' ');
    if (nameEn) {
      body.nameEn = nameEn;
    }
    this.saving.set(true);
    this.api.createProvisional(body).subscribe({
      next: (created) => {
        this.toasts.success('patients.provisional.created');
        this.ref.close({ patientId: created.id, mobile: body.mobile });
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.errors.handle(error, { codeFields: this.codeFields() });
      },
    });
  }

  /** With one center the select is hidden: center codes are toasted instead of shown on it. */
  private codeFields(): Readonly<Record<string, string>> {
    if (this.centerOptions().length > 1) {
      return CODE_FIELDS;
    }
    return Object.fromEntries(Object.entries(CODE_FIELDS).filter(([, f]) => f !== 'centerId'));
  }
}
