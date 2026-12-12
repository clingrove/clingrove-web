import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  ClgBilingualField,
  ClgButton,
  ClgControlErrorPipe,
  ClgDialog,
  ClgProgressBar,
  ClgSelect,
  ClgSelectOption,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';

import { AdminErrors } from '../admin-errors';
import { PatientSettingsApi } from './patient-settings-api';
import {
  PAYER_TYPES,
  Payer,
  PayerRequest,
  PayerType,
  ReferralSource,
  ReferralSourceRequest,
  SettingsKind,
} from './patient-settings.models';

/** Name limits of patient-service (PayerRequest 150, ReferralSourceRequest 100). */
const MAX_NAME: Readonly<Record<SettingsKind, number>> = { payers: 150, 'referral-sources': 100 };

/** Name conflicts come without a field: shown under the English name. */
const CODE_FIELDS = {
  'patient.payer-name-taken': 'nameEn',
  'patient.referral-source-name-taken': 'nameEn',
} as const;

export interface SettingsItemData {
  kind: SettingsKind;
  /** Edit this entry; leave out to add one. */
  item?: Payer | ReferralSource;
}

/** Add or edit a payer (type + names) or a referral source (names). Closes with true on save. */
@Component({
  selector: 'app-settings-item-dialog',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgBilingualField,
    ClgButton,
    ClgControlErrorPipe,
    ClgDialog,
    ClgProgressBar,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog [titleKey]="prefix + (editing ? '.edit' : '.add')">
      @if (loading()) {
        <clg-progress-bar />
      }
      <form
        class="flex flex-col gap-4"
        [formGroup]="form"
        (ngSubmit)="save()"
        novalidate
        id="settings-item-form"
      >
        @if (isPayer) {
          <clg-select
            labelKey="admin.payers.fields.type"
            placeholderKey="admin.choose"
            field="type"
            [options]="typeOptions"
            formControlName="type"
            [error]="form.controls.type | clgControlError"
          />
        }
        <clg-bilingual-field
          [labelKey]="prefix + '.fields.name'"
          arField="nameAr"
          enField="nameEn"
          [ar]="form.controls.nameAr"
          [en]="form.controls.nameEn"
        />
      </form>
      <ng-container clgDialogActions>
        <button clgButton type="button" (click)="ref.close(false)">
          {{ 'admin.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          variant="primary"
          type="submit"
          form="settings-item-form"
          data-testid="save"
          [disabled]="saving() || loading()"
        >
          {{ 'admin.actions.save' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class SettingsItemDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly data = inject<SettingsItemData>(DIALOG_DATA);
  private readonly api = inject(PatientSettingsApi);
  private readonly errors = inject(AdminErrors);

  protected readonly editing = !!this.data.item;
  protected readonly isPayer = this.data.kind === 'payers';
  protected readonly prefix = this.isPayer ? 'admin.payers' : 'admin.referralSources';
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private etag = '';

  protected readonly typeOptions: ClgSelectOption[] = PAYER_TYPES.map((t) => ({
    value: t,
    labelKey: `admin.payers.types.${t}`,
  }));

  readonly form = new FormGroup({
    type: new FormControl('', {
      nonNullable: true,
      validators: this.isPayer ? [Validators.required] : [],
    }),
    nameAr: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(MAX_NAME[this.data.kind])],
    }),
    nameEn: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(MAX_NAME[this.data.kind])],
    }),
  });

  constructor() {
    if (this.data.item) {
      this.show(this.data.item);
      this.load();
    }
  }

  /** Reads the entry and its ETag (again after a 412). */
  load(): void {
    const item = this.data.item;
    if (!item) {
      return;
    }
    this.loading.set(true);
    this.api
      .list(this.data.kind)
      .get(item.id)
      .subscribe({
        next: ({ value, etag }) => {
          this.etag = etag;
          this.show(value);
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
    const v = this.form.getRawValue();
    const names: ReferralSourceRequest = { nameAr: v.nameAr.trim(), nameEn: v.nameEn.trim() };
    const body: PayerRequest | ReferralSourceRequest = this.isPayer
      ? { type: v.type as PayerType, ...names }
      : names;
    const api = this.api.list(this.data.kind);
    const item = this.data.item;
    const call: Observable<unknown> = item
      ? api.update(item.id, body, this.etag)
      : api.create(body);
    this.saving.set(true);
    call.subscribe({
      next: () => this.ref.close(true),
      error: (error: unknown) => {
        this.saving.set(false);
        if (this.errors.handle(error, { codeFields: CODE_FIELDS }).stale) {
          this.load();
        }
      },
    });
  }

  private show(item: Payer | ReferralSource): void {
    this.form.reset({
      type: 'type' in item ? item.type : '',
      nameAr: item.nameAr,
      nameEn: item.nameEn,
    });
  }
}
