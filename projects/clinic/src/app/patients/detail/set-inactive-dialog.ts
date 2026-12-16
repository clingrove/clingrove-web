import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgButton,
  ClgControlErrorPipe,
  ClgDialog,
  ClgInput,
  ClgSelect,
  ClgSelectOption,
  ToastService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AdminErrors } from '../../admin/admin-errors';
import { PatientsApi } from '../patients-api';
import {
  DeactivateRequest,
  DeskInactiveReason,
  DoctorOption,
  PatientStatus,
  PatientStatusView,
} from '../patients.models';

export interface SetInactiveDialogData {
  patientId: string;
  status: PatientStatus;
  /** For the date-of-death check: not before birth. */
  dateOfBirth: string | null;
}

/** Server codes and the field they belong to (LLD-PAT-03 §3, §8). */
const CODE_FIELDS: Readonly<Record<string, string>> = {
  'patient.inactive-reason-invalid': 'reason',
  'patient.date-of-death-invalid': 'dateOfDeath',
  'patient.doctor-invalid': 'confirmingDoctorId',
};

/** Today in Africa/Cairo as yyyy-MM-dd. */
export function cairoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(now);
}

/**
 * "Set inactive" (LLD-PAT-03 §3, §7): reason and note; DECEASED (Registered patients only) also
 * needs the date of death and the confirming doctor, picked from the active doctors of the org.
 * The server checks the role and every rule again; this dialog only helps the receptionist.
 */
@Component({
  selector: 'app-set-inactive-dialog',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgAlert,
    ClgButton,
    ClgControlErrorPipe,
    ClgDialog,
    ClgInput,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="patients.detail.inactive.title">
      <form
        id="set-inactive-form"
        class="flex flex-col gap-5"
        novalidate
        autocomplete="off"
        [formGroup]="form"
        (ngSubmit)="save()"
      >
        <clg-alert tone="warning" data-testid="intro">
          {{ 'patients.detail.inactive.intro' | transloco }}
        </clg-alert>
        <clg-select
          labelKey="patients.detail.inactive.reason"
          placeholderKey="patients.register.choose"
          field="reason"
          formControlName="reason"
          data-testid="reason-select"
          [options]="reasonOptions"
          [error]="form.controls.reason | clgControlError"
        />
        @if (deceased()) {
          <clg-input
            labelKey="patients.detail.inactive.dateOfDeath"
            field="dateOfDeath"
            type="date"
            formControlName="dateOfDeath"
            [error]="form.controls.dateOfDeath | clgControlError"
          />
          @if (doctorsFailed()) {
            <clg-alert data-testid="doctors-failed">
              {{ 'patients.detail.inactive.doctorsFailed' | transloco }}
            </clg-alert>
          } @else if (doctors() && doctorOptions().length === 0) {
            <clg-alert data-testid="no-doctors">
              {{ 'patients.detail.inactive.noDoctors' | transloco }}
            </clg-alert>
          } @else {
            <clg-select
              labelKey="patients.detail.inactive.confirmingDoctor"
              placeholderKey="patients.register.choose"
              field="confirmingDoctorId"
              formControlName="confirmingDoctorId"
              data-testid="doctor-select"
              [options]="doctorOptions()"
              [error]="form.controls.confirmingDoctorId | clgControlError"
            />
          }
        }
        <clg-input
          labelKey="patients.detail.inactive.note"
          field="note"
          hintKey="patients.detail.inactive.noteHint"
          formControlName="note"
          [error]="form.controls.note | clgControlError"
        />
      </form>
      <ng-container clgDialogActions>
        <button clgButton type="button" data-testid="cancel" (click)="ref.close()">
          {{ 'admin.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          variant="danger"
          type="submit"
          form="set-inactive-form"
          data-testid="save"
          [disabled]="saving()"
        >
          {{ 'patients.detail.inactive.save' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class SetInactiveDialog {
  protected readonly ref = inject<DialogRef<PatientStatusView>>(DialogRef);
  protected readonly data = inject<SetInactiveDialogData>(DIALOG_DATA);
  private readonly api = inject(PatientsApi);
  private readonly errors = inject(AdminErrors);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly saving = signal(false);
  /** null until loaded (only when DECEASED is chosen). */
  protected readonly doctors = signal<DoctorOption[] | null>(null);
  protected readonly doctorsFailed = signal(false);

  /** DECEASED applies to Registered patients only; PATIENT_REQUEST to any. */
  protected readonly reasonOptions: readonly ClgSelectOption[] = (
    (this.data.status === 'REGISTERED'
      ? ['DECEASED', 'PATIENT_REQUEST']
      : ['PATIENT_REQUEST']) as DeskInactiveReason[]
  ).map((reason) => ({ value: reason, labelKey: `patients.detail.reasons.${reason}` }));

  readonly form = new FormGroup({
    reason: new FormControl<DeskInactiveReason | ''>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    dateOfDeath: new FormControl('', { nonNullable: true }),
    confirmingDoctorId: new FormControl('', { nonNullable: true }),
    note: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(500)],
    }),
  });

  private readonly reason = toSignal(this.form.controls.reason.valueChanges, {
    initialValue: this.form.controls.reason.value,
  });
  protected readonly deceased = computed(() => this.reason() === 'DECEASED');

  protected readonly doctorOptions = computed<ClgSelectOption[]>(() => {
    const ar = this.language.language() === 'ar';
    return (this.doctors() ?? []).map((doctor) => ({
      value: doctor.id,
      label: (ar ? doctor.fullNameAr : doctor.fullNameEn) || doctor.fullNameAr,
    }));
  });

  constructor() {
    this.form.controls.reason.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((reason) => this.onReason(reason));
  }

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) {
      return;
    }
    const value = this.form.getRawValue();
    const note = value.note.trim();
    if (!note) {
      this.form.controls.note.setErrors({ required: true });
      return;
    }
    const body: DeactivateRequest = { reason: value.reason as DeskInactiveReason, note };
    if (body.reason === 'DECEASED') {
      body.dateOfDeath = value.dateOfDeath;
      body.confirmingDoctorId = value.confirmingDoctorId;
    }
    this.saving.set(true);
    this.api.deactivate(this.data.patientId, body).subscribe({
      next: (status) => {
        this.toasts.success('patients.detail.inactive.done');
        this.ref.close(status);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.errors.handle(error, { codeFields: CODE_FIELDS });
      },
    });
  }

  /** DECEASED needs date of death and doctor; the doctor list loads the first time. */
  private onReason(reason: DeskInactiveReason | ''): void {
    const { dateOfDeath, confirmingDoctorId } = this.form.controls;
    if (reason === 'DECEASED') {
      dateOfDeath.setValidators([Validators.required, this.dateOfDeathValidator]);
      confirmingDoctorId.setValidators([Validators.required]);
      if (this.doctors() === null) {
        this.loadDoctors();
      }
    } else {
      dateOfDeath.clearValidators();
      confirmingDoctorId.clearValidators();
    }
    dateOfDeath.updateValueAndValidity();
    confirmingDoctorId.updateValueAndValidity();
  }

  private loadDoctors(): void {
    this.doctorsFailed.set(false);
    this.api
      .doctors()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (doctors) => this.doctors.set(doctors),
        error: () => this.doctorsFailed.set(true),
      });
  }

  /** Not in the future, not before the date of birth (the server checks the same). */
  private readonly dateOfDeathValidator = (control: AbstractControl): ValidationErrors | null => {
    const value = control.value as string;
    if (!value) {
      return null;
    }
    const tooEarly = this.data.dateOfBirth !== null && value < this.data.dateOfBirth;
    return value > cairoToday() || tooEarly ? { 'patient.date-of-death-invalid': true } : null;
  };
}
