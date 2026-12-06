import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgDialog, ClgProgressBar } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { forkJoin } from 'rxjs';

import { AdminCentersApi, DoctorsApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import { Center, Doctor, DoctorIdentity } from '../admin.models';
import { formatDay, localName } from '../format';
import { CenterPicker } from './center-picker';

export interface DoctorDialogData {
  doctor: Doctor;
}

/**
 * "Show ID" (UC-9): the masked National ID first; the full ID and birth date only after
 * "Show", from the audited endpoint. Kept in this dialog's state only and dropped on "Hide",
 * on close and on navigation (the CDK closes dialogs on navigation).
 */
@Component({
  selector: 'app-show-id-dialog',
  imports: [TranslocoPipe, ClgButton, ClgDialog, ClgProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="admin.doctors.showId.title">
      <div class="flex flex-col gap-3">
        <p class="font-medium text-ink-900">{{ name() }}</p>
        @if (loading()) {
          <clg-progress-bar />
        }
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt class="text-ink-600">{{ 'admin.doctors.fields.nationalId' | transloco }}</dt>
          <dd dir="ltr" class="text-start font-mono" data-testid="national-id">
            {{ identity()?.nationalId ?? data.doctor.nationalIdMasked }}
          </dd>
          @if (identity(); as id) {
            <dt class="text-ink-600">{{ 'admin.doctors.fields.dateOfBirth' | transloco }}</dt>
            <dd data-testid="date-of-birth">{{ day(id.dateOfBirth) }}</dd>
          }
        </dl>
        <p class="text-xs text-ink-600">{{ 'admin.doctors.showId.audited' | transloco }}</p>
        @if (error(); as message) {
          <p class="text-sm text-danger-700" role="alert" data-testid="dialog-error">
            {{ message }}
          </p>
        }
      </div>
      <ng-container clgDialogActions>
        @if (identity()) {
          <button clgButton type="button" data-testid="hide-id" (click)="hide()">
            {{ 'admin.doctors.showId.hide' | transloco }}
          </button>
        } @else {
          <button
            clgButton
            variant="primary"
            type="button"
            data-testid="reveal-id"
            [disabled]="loading()"
            (click)="reveal()"
          >
            {{ 'admin.doctors.showId.show' | transloco }}
          </button>
        }
        <button clgButton type="button" data-testid="close" (click)="ref.close()">
          {{ 'admin.actions.close' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class ShowIdDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly data = inject<DoctorDialogData>(DIALOG_DATA);
  private readonly api = inject(DoctorsApi);
  private readonly errors = inject(AdminErrors);
  private readonly language = inject(LanguageService);

  /** The revealed identity; null unless "Show" was pressed in this open dialog. */
  readonly identity = signal<DoctorIdentity | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly name = computed(() => {
    const d = this.data.doctor;
    return this.language.language() === 'ar' ? d.fullNameAr : d.fullNameEn;
  });

  constructor() {
    this.ref.closed.subscribe(() => this.hide());
    inject(DestroyRef).onDestroy(() => this.hide());
  }

  reveal(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.identity(this.data.doctor.id).subscribe({
      next: (identity) => {
        this.loading.set(false);
        this.identity.set(identity);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.errors.handle(error, { inline: true }).message);
      },
    });
  }

  hide(): void {
    this.identity.set(null);
  }

  protected day(iso: string): string {
    return formatDay(iso, this.language.language());
  }
}

/**
 * "Assign centers" (UC-8): only active centers that offer the doctor's specialty can be
 * chosen (R-2, R-9). Reads the doctor for its ETag; closes with true when saved.
 */
@Component({
  selector: 'app-assign-centers-dialog',
  imports: [TranslocoPipe, ClgButton, ClgDialog, ClgProgressBar, CenterPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="admin.doctors.assign.title">
      <div class="flex flex-col gap-3">
        <p class="font-medium text-ink-900">
          {{ name() }} · <span class="text-ink-600">{{ specialtyName() }}</span>
        </p>
        @if (loading()) {
          <clg-progress-bar />
        } @else {
          <app-center-picker
            [centers]="centers()"
            [specialtyId]="doctor().specialty.id"
            [assigned]="doctor().centers"
            [value]="chosen()"
            (valueChange)="chosen.set($event)"
          />
        }
        @if (error(); as message) {
          <p class="text-sm text-danger-700" role="alert" data-testid="dialog-error">
            {{ message }}
          </p>
        }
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
export class AssignCentersDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly data = inject<DoctorDialogData>(DIALOG_DATA);
  private readonly api = inject(DoctorsApi);
  private readonly centersApi = inject(AdminCentersApi);
  private readonly errors = inject(AdminErrors);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly doctor = signal<Doctor>(this.data.doctor);
  protected readonly centers = signal<Center[]>([]);
  readonly chosen = signal<string[]>(this.data.doctor.centers.map((c) => c.id));
  private etag = `"${this.data.doctor.version}"`;

  protected readonly name = computed(() =>
    this.language.language() === 'ar' ? this.doctor().fullNameAr : this.doctor().fullNameEn,
  );
  protected readonly specialtyName = computed(() =>
    localName(this.doctor().specialty, this.language.language()),
  );

  constructor() {
    this.load();
  }

  /** The doctor with its ETag (again after a 412) and the active centers. */
  load(): void {
    this.loading.set(true);
    forkJoin([this.api.get(this.data.doctor.id), this.centersApi.list(0, 100, true)]).subscribe({
      next: ([{ value, etag }, centers]) => {
        this.doctor.set(value);
        this.etag = etag;
        this.chosen.set(value.centers.map((c) => c.id));
        this.centers.set(centers.content);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  save(): void {
    this.saving.set(true);
    this.error.set(null);
    this.api.replaceCenters(this.doctor().id, this.chosen(), this.etag).subscribe({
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

/**
 * Confirms deactivating a doctor and explains R-8: the login is disabled, unless the doctor
 * is also Org Admin — then only the doctor role goes. Closes with true to go ahead.
 */
@Component({
  selector: 'app-deactivate-doctor-dialog',
  imports: [TranslocoPipe, ClgButton, ClgDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="admin.doctors.deactivateDialog.title">
      <div class="flex flex-col gap-2">
        <p class="font-medium text-ink-900">{{ name }}</p>
        <p>{{ 'admin.doctors.deactivateDialog.login' | transloco }}</p>
        <p
          class="rounded-md border-s-4 border-forest-500 bg-forest-50 px-3 py-2 text-forest-900"
          data-testid="r8-hint"
        >
          {{ 'admin.doctors.deactivateDialog.orgAdmin' | transloco }}
        </p>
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
          {{ 'admin.doctors.deactivate' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class DeactivateDoctorDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly data = inject<DoctorDialogData>(DIALOG_DATA);
  protected readonly name =
    inject(LanguageService).language() === 'ar'
      ? this.data.doctor.fullNameAr
      : this.data.doctor.fullNameEn;
}
