import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBilingualField,
  ClgButton,
  ClgControlErrorPipe,
  ClgDialog,
  ClgInput,
  ClgPhoneInput,
  ClgProgressBar,
  egyptianMobileValidator,
  toNationalPhone,
} from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable } from 'rxjs';

import { AdminErrors } from '../admin-errors';
import { Center, StaffItem } from '../admin.models';
import { nationalPhone } from '../format';
import { StaffApi } from '../staff-api';
import { StaffCenters } from './staff-centers';

/** Codes the server sends without a field, and the field they belong to. */
const CODE_FIELDS = { 'user.email-taken': 'email' } as const;
/** Client check with the server's code: at least one center. */
const CENTER_REQUIRED = 'staff.center-required';

export interface StaffDialogData {
  /** All centers of the org (for names and the picker). */
  centers: readonly Center[];
  /** Edit this receptionist; leave out to create one. */
  staff?: StaffItem;
}

function newKey(): string {
  return crypto.randomUUID();
}

/**
 * New receptionist (names, email, mobile, centers: the invite email follows) or edit
 * (names and mobile; the email can't change). Closes with true on save.
 */
@Component({
  selector: 'app-staff-form-dialog',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgAlert,
    ClgBilingualField,
    ClgButton,
    ClgControlErrorPipe,
    ClgDialog,
    ClgInput,
    ClgPhoneInput,
    ClgProgressBar,
    StaffCenters,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog [titleKey]="editing ? 'admin.staff.edit' : 'admin.staff.new'">
      @if (loading()) {
        <clg-progress-bar />
      }
      <form
        class="flex flex-col gap-4"
        [formGroup]="form"
        (ngSubmit)="save()"
        novalidate
        id="staff-form"
      >
        <clg-bilingual-field
          labelKey="admin.staff.fields.name"
          arField="fullNameAr"
          enField="fullNameEn"
          [ar]="form.controls.fullNameAr"
          [en]="form.controls.fullNameEn"
        />
        <clg-input
          type="email"
          labelKey="admin.fields.email"
          field="email"
          dir="ltr"
          autocomplete="off"
          [hintKey]="editing ? null : 'admin.staff.inviteHint'"
          formControlName="email"
          [error]="form.controls.email | clgControlError"
        />
        <clg-phone-input
          labelKey="admin.fields.mobile"
          field="mobile"
          [control]="form.controls.mobile"
        />
        @if (!editing) {
          <app-staff-centers
            [centers]="data.centers"
            [value]="centerIds()"
            [error]="centersError()"
            (valueChange)="setCenters($event)"
          />
        }
      </form>
      @if (error(); as message) {
        <clg-alert data-testid="dialog-error">{{ message }}</clg-alert>
      }
      <ng-container clgDialogActions>
        <button clgButton type="button" (click)="ref.close(false)">
          {{ 'admin.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          variant="primary"
          type="submit"
          form="staff-form"
          data-testid="save"
          [disabled]="saving() || loading()"
        >
          {{ 'admin.actions.save' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class StaffFormDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly data = inject<StaffDialogData>(DIALOG_DATA);
  private readonly api = inject(StaffApi);
  private readonly errors = inject(AdminErrors);
  private readonly transloco = inject(TranslocoService);

  protected readonly editing = !!this.data.staff;
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly centerIds = signal<string[]>([]);
  protected readonly centersError = signal<string | null>(null);
  private etag = '';
  /** One key per create attempt; a retry after a failure sends the same key. */
  private readonly idempotencyKey = newKey();

  readonly form = new FormGroup({
    fullNameAr: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150)],
    }),
    fullNameEn: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150)],
    }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(254)],
    }),
    mobile: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, egyptianMobileValidator],
    }),
  });

  constructor() {
    if (this.data.staff) {
      this.form.controls.email.disable();
      this.load();
    }
  }

  /** Reads the receptionist with email, mobile and ETag (again after a 412). */
  load(): void {
    const staff = this.data.staff;
    if (!staff) {
      return;
    }
    this.loading.set(true);
    this.api.get(staff.id).subscribe({
      next: ({ value, etag }) => {
        this.etag = etag;
        this.form.reset({
          fullNameAr: value.fullNameAr,
          fullNameEn: value.fullNameEn,
          email: value.email,
          mobile: nationalPhone(value.mobile),
        });
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected setCenters(ids: string[]): void {
    this.centerIds.set(ids);
    this.centersError.set(null);
  }

  save(): void {
    this.form.markAllAsTouched();
    const noCenter = !this.editing && this.centerIds().length === 0;
    this.centersError.set(noCenter ? this.transloco.translate(`errors.${CENTER_REQUIRED}`) : null);
    if (this.form.invalid || noCenter || this.saving()) {
      return;
    }
    const v = this.form.getRawValue();
    const fields = {
      fullNameAr: v.fullNameAr.trim(),
      fullNameEn: v.fullNameEn.trim(),
      mobile: toNationalPhone(v.mobile),
    };
    const staff = this.data.staff;
    const call: Observable<unknown> = staff
      ? this.api.update(staff.id, fields, this.etag)
      : this.api.create(
          { ...fields, email: v.email.trim().toLowerCase(), centerIds: this.centerIds() },
          this.idempotencyKey,
        );
    this.saving.set(true);
    this.error.set(null);
    call.subscribe({
      next: () => this.ref.close(true),
      error: (error: unknown) => {
        this.saving.set(false);
        const result = this.errors.handle(error, { codeFields: CODE_FIELDS, inline: true });
        if (result.stale) {
          this.load();
        } else if (!result.onField) {
          this.error.set(result.message);
        }
      },
    });
  }
}

/** Replaces a receptionist's centers (at least one active). Closes with true on save. */
@Component({
  selector: 'app-staff-centers-dialog',
  imports: [TranslocoPipe, ClgButton, ClgDialog, ClgProgressBar, StaffCenters],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="admin.staff.centersDialog">
      <div class="flex flex-col gap-3">
        <p class="text-xs font-semibold tracking-wider text-forest-700 uppercase" dir="auto">
          {{ name }}
        </p>
        @if (loading()) {
          <clg-progress-bar />
        }
        <app-staff-centers
          [centers]="data.centers"
          [value]="chosen()"
          [assigned]="assigned()"
          [disabled]="loading() || saving()"
          [error]="error()"
          (valueChange)="choose($event)"
        />
      </div>
      <ng-container clgDialogActions>
        <button clgButton type="button" (click)="ref.close(false)">
          {{ 'admin.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          variant="primary"
          type="button"
          data-testid="save-centers"
          [disabled]="loading() || saving()"
          (click)="save()"
        >
          {{ 'admin.actions.save' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class StaffCentersDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly data = inject<StaffDialogData>(DIALOG_DATA);
  private readonly api = inject(StaffApi);
  private readonly errors = inject(AdminErrors);
  private readonly transloco = inject(TranslocoService);

  private readonly staff = this.data.staff as StaffItem;
  protected readonly name =
    inject(LanguageService).language() === 'ar' ? this.staff.fullNameAr : this.staff.fullNameEn;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly assigned = signal<string[]>(this.staff.centerIds);
  readonly chosen = signal<string[]>(this.staff.centerIds);
  private etag = '';

  constructor() {
    this.load();
  }

  /** The receptionist's centers and ETag (again after a 412). */
  load(): void {
    this.loading.set(true);
    this.api.get(this.staff.id).subscribe({
      next: ({ value, etag }) => {
        this.etag = etag;
        this.assigned.set(value.centerIds);
        this.chosen.set(value.centerIds);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected choose(ids: string[]): void {
    this.chosen.set(ids);
    this.error.set(null);
  }

  save(): void {
    if (this.chosen().length === 0) {
      this.error.set(this.transloco.translate(`errors.${CENTER_REQUIRED}`));
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api.replaceCenters(this.staff.id, this.chosen(), this.etag).subscribe({
      next: () => this.ref.close(true),
      error: (error: unknown) => {
        this.saving.set(false);
        const result = this.errors.handle(error, { inline: true });
        if (result.stale) {
          this.load();
        } else {
          this.error.set(result.message);
        }
      },
    });
  }
}

/** Confirms deactivating a receptionist: their login is disabled. Closes with true to go ahead. */
@Component({
  selector: 'app-deactivate-staff-dialog',
  imports: [TranslocoPipe, ClgButton, ClgDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="admin.staff.deactivateDialog.title">
      <div class="flex flex-col gap-2">
        <p class="font-medium text-ink-900">{{ name }}</p>
        <p>{{ 'admin.staff.deactivateDialog.login' | transloco }}</p>
      </div>
      <ng-container clgDialogActions>
        <button clgButton type="button" (click)="ref.close(false)">
          {{ 'admin.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          variant="danger"
          type="button"
          data-testid="confirm-deactivate"
          (click)="ref.close(true)"
        >
          {{ 'admin.staff.deactivate' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class DeactivateStaffDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly data = inject<StaffDialogData>(DIALOG_DATA);
  protected readonly name =
    inject(LanguageService).language() === 'ar'
      ? this.data.staff!.fullNameAr
      : this.data.staff!.fullNameEn;
}
