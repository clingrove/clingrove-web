import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '@clingrove/auth';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBadge,
  ClgBadgeTone,
  ClgButton,
  ClgDialogService,
  ClgEmptyState,
  ClgInput,
  ClgPageHeader,
  ClgProgressBar,
  ClgSelect,
  ClgSelectOption,
  ClgTable,
  ClgTableColumn,
  FormErrorsService,
  toNationalPhone,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AdminErrors } from '../admin/admin-errors';
import { RECEPTIONIST } from '../menu';
import { PatientsApi } from './patients-api';
import { PatientSearchRequest, PatientStatus, PatientSummary } from './patients.models';
import { ProvisionalDialog, ProvisionalDialogResult } from './provisional-dialog';
import { RegisterHandoff } from './register/register-handoff';

/** What the receptionist searches by (LLD-PAT-01 §4.4); each sends exactly one key. */
export type PatientSearchKind = 'nationalId' | 'passport' | 'mrn' | 'mobile' | 'name';

export const SEARCH_KINDS: readonly PatientSearchKind[] = [
  'nationalId',
  'mobile',
  'mrn',
  'name',
  'passport',
];

export interface PatientSearchValues {
  nationalId: string;
  passportNumber: string;
  nationality: string;
  mrn: string;
  mobile: string;
  nameAr: string;
  dateOfBirth: string;
}

/** Status badge tone: Provisional needs completing, Registered is active, Inactive is muted. */
export const STATUS_TONES: Readonly<Record<PatientStatus, ClgBadgeTone>> = {
  PROVISIONAL: 'warning',
  REGISTERED: 'success',
  INACTIVE: 'neutral',
};

/** Arabic-Indic digits typed on an Arabic keyboard become ASCII; spaces are dropped. */
function digits(value: string): string {
  return value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\s+/g, '');
}

/** The search body for the chosen kind, or null while its fields are empty. */
export function searchRequest(
  kind: PatientSearchKind,
  values: PatientSearchValues,
): PatientSearchRequest | null {
  switch (kind) {
    case 'nationalId': {
      const nationalId = digits(values.nationalId);
      return nationalId ? { nationalId } : null;
    }
    case 'passport': {
      const passportNumber = values.passportNumber.replace(/\s+/g, '').toUpperCase();
      const nationality = values.nationality.trim().toUpperCase();
      return passportNumber ? { passportNumber, nationality } : null;
    }
    case 'mrn': {
      const mrn = digits(values.mrn);
      return mrn ? { mrn } : null;
    }
    case 'mobile': {
      const mobile = toNationalPhone(values.mobile);
      return mobile ? { mobile } : null;
    }
    case 'name': {
      const nameAr = values.nameAr.trim().replace(/\s+/g, ' ');
      if (!nameAr) {
        return null;
      }
      return values.dateOfBirth ? { nameAr, dateOfBirth: values.dateOfBirth } : { nameAr };
    }
  }
}

/**
 * Patients search (LLD-PAT-01 §4.4): receptionists and doctors search; only receptionists add a
 * Provisional patient (§3.4). Search values and results live in this component only: never in
 * the URL, query string, localStorage or sessionStorage (PAT-90 §3, A7-rule).
 */
@Component({
  selector: 'app-patients-page',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgBadge,
    ClgButton,
    ClgEmptyState,
    ClgInput,
    ClgPageHeader,
    ClgProgressBar,
    ClgSelect,
    ClgTable,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="patients.listEyebrow" titleKey="patients.title">
        @if (canCreate()) {
          <ng-container clgPageHeaderActions>
            <button
              clgButton
              type="button"
              data-testid="new-provisional"
              (click)="newProvisional()"
            >
              {{ 'patients.provisional.new' | transloco }}
            </button>
            <a
              clgButton
              variant="primary"
              routerLink="/patients/register"
              data-testid="register-patient"
            >
              {{ 'patients.register.action' | transloco }}
            </a>
          </ng-container>
        }
      </clg-page-header>

      <form
        class="flex flex-wrap items-end gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
        role="search"
        novalidate
        autocomplete="off"
        [formGroup]="form"
        (ngSubmit)="search()"
      >
        <div class="w-48">
          <clg-select
            labelKey="patients.search.by"
            formControlName="kind"
            data-testid="search-kind"
            [options]="kindOptions"
          />
        </div>
        @switch (kind()) {
          @case ('nationalId') {
            <div class="min-w-64 flex-1">
              <clg-input
                labelKey="patients.fields.nationalId"
                field="nationalId"
                dir="ltr"
                inputmode="numeric"
                formControlName="nationalId"
              />
            </div>
          }
          @case ('passport') {
            <div class="min-w-48 flex-1">
              <clg-input
                labelKey="patients.fields.passportNumber"
                field="passportNumber"
                dir="ltr"
                formControlName="passportNumber"
              />
            </div>
            <div class="w-32">
              <clg-input
                labelKey="patients.fields.nationality"
                field="nationality"
                dir="ltr"
                placeholder="SD"
                formControlName="nationality"
              />
            </div>
          }
          @case ('mrn') {
            <div class="min-w-64 flex-1">
              <clg-input
                labelKey="patients.fields.mrn"
                field="mrn"
                dir="ltr"
                placeholder="0000123-0"
                formControlName="mrn"
              />
            </div>
          }
          @case ('mobile') {
            <div class="min-w-64 flex-1">
              <clg-input
                labelKey="patients.fields.mobile"
                field="mobile"
                type="tel"
                dir="ltr"
                inputmode="tel"
                placeholder="01XXXXXXXXX"
                formControlName="mobile"
              />
            </div>
          }
          @case ('name') {
            <div class="min-w-64 flex-1">
              <clg-input
                labelKey="patients.fields.nameAr"
                field="nameAr"
                dir="rtl"
                lang="ar"
                formControlName="nameAr"
              />
            </div>
            <div class="w-44">
              <clg-input
                labelKey="patients.fields.dateOfBirthOptional"
                field="dateOfBirth"
                type="date"
                formControlName="dateOfBirth"
              />
            </div>
          }
        }
        <button clgButton type="submit" data-testid="search" [disabled]="loading()">
          {{ 'patients.search.go' | transloco }}
        </button>
      </form>

      @if (hint()) {
        <p class="text-sm text-ink-600" role="status" data-testid="search-hint">
          {{ hint()! | transloco }}
        </p>
      }
      @if (loading()) {
        <clg-progress-bar />
      }
      @if (results(); as rows) {
        @if (rows.length === 0) {
          <clg-empty-state titleKey="patients.search.none" data-testid="no-results" />
        } @else {
          <p class="text-sm text-ink-600" role="status" data-testid="result-count">
            {{ 'patients.search.count' | transloco: { count: rows.length } }}
          </p>
          <clg-table [columns]="columns" [rows]="rows" [trackBy]="trackById">
            <ng-template #cell let-row let-column="column">
              @switch (column.key) {
                @case ('fullNameAr') {
                  <div class="flex flex-col" data-testid="patient-name">
                    <!-- The name opens the patient; the link covers the whole row. -->
                    <a
                      class="font-semibold text-forest-800 underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-forest-700"
                      data-testid="open-patient"
                      [routerLink]="['/patients', row.id]"
                    >
                      {{ name(row) }}
                    </a>
                    @if (otherName(row); as other) {
                      <span class="text-sm text-ink-600" [attr.lang]="ar() ? 'en' : 'ar'">
                        {{ other }}
                      </span>
                    }
                  </div>
                }
                @case ('nationalIdMasked') {
                  <span dir="ltr" class="font-mono" data-testid="patient-identity">
                    {{ row.nationalIdMasked ?? row.passportMasked ?? '—' }}
                  </span>
                }
                @case ('status') {
                  <div class="flex flex-wrap items-center gap-2">
                    <clg-badge [tone]="tone(row.status)" data-testid="status-badge">
                      {{ 'patients.status.' + row.status | transloco }}
                    </clg-badge>
                    @if (canCreate() && row.status === 'PROVISIONAL') {
                      <!-- Above the row link, so it opens Register, not the patient. -->
                      <button
                        clgButton
                        variant="ghost"
                        type="button"
                        class="relative z-10"
                        data-testid="complete-registration"
                        (click)="completeRegistration(row)"
                      >
                        {{ 'patients.register.complete' | transloco }}
                      </button>
                    }
                  </div>
                }
                @default {
                  <span dir="ltr">{{ row[column.key] ?? '—' }}</span>
                }
              }
            </ng-template>
          </clg-table>
        }
      } @else if (!loading() && !hint()) {
        <!-- Before the first search: say what to do. -->
        <clg-empty-state titleKey="patients.search.start" data-testid="search-start" />
      }
    </section>
  `,
})
export class PatientsPage {
  private readonly api = inject(PatientsApi);
  private readonly auth = inject(AuthService);
  private readonly dialogs = inject(ClgDialogService);
  private readonly errors = inject(AdminErrors);
  private readonly formErrors = inject(FormErrorsService);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly handoff = inject(RegisterHandoff);

  readonly form = new FormGroup({
    kind: new FormControl<PatientSearchKind>('nationalId', { nonNullable: true }),
    nationalId: new FormControl('', { nonNullable: true }),
    passportNumber: new FormControl('', { nonNullable: true }),
    nationality: new FormControl('', { nonNullable: true }),
    mrn: new FormControl('', { nonNullable: true }),
    mobile: new FormControl('', { nonNullable: true }),
    nameAr: new FormControl('', { nonNullable: true }),
    dateOfBirth: new FormControl('', { nonNullable: true }),
  });

  protected readonly kindOptions: readonly ClgSelectOption[] = SEARCH_KINDS.map((kind) => ({
    value: kind,
    labelKey: `patients.search.kinds.${kind}`,
  }));
  protected readonly columns: readonly ClgTableColumn<PatientSummary>[] = [
    { key: 'fullNameAr', headerKey: 'patients.columns.name' },
    { key: 'mrn', headerKey: 'patients.columns.mrn' },
    { key: 'nationalIdMasked', headerKey: 'patients.columns.identity' },
    { key: 'mobile', headerKey: 'patients.columns.mobile' },
    { key: 'dateOfBirth', headerKey: 'patients.columns.dateOfBirth' },
    { key: 'status', headerKey: 'patients.columns.status' },
  ];
  protected readonly trackById = (row: PatientSummary) => row.id;

  protected readonly kind = toSignal(this.form.controls.kind.valueChanges, {
    initialValue: this.form.controls.kind.value,
  });
  protected readonly loading = signal(false);
  /** null until the first search; then the last results. */
  protected readonly results = signal<PatientSummary[] | null>(null);
  protected readonly hint = signal<string | null>(null);
  /** Doctors only read (PAT-90 §5): no New provisional. */
  protected readonly canCreate = computed(() => this.auth.roles().includes(RECEPTIONIST));
  protected readonly ar = () => this.language.language() === 'ar';

  constructor() {
    // Coming back from Register (registered, or "Open" on the duplicate card): show that patient.
    const pending = this.handoff.takeSearch();
    if (pending?.mrn) {
      this.form.patchValue({ kind: 'mrn', mrn: pending.mrn });
      this.search();
    }
  }

  /** Opens Register for this Provisional; its name, mobile and center go in memory, not the URL. */
  protected completeRegistration(row: PatientSummary): void {
    this.handoff.givePrefill({
      id: row.id,
      nameAr: row.fullNameAr,
      nameEn: row.fullNameEn,
      mobile: row.mobile,
      centerId: row.registeredCenterId,
    });
    void this.router.navigate(['/patients', row.id, 'register']);
  }

  search(): void {
    const values = this.form.getRawValue();
    const body = searchRequest(values.kind, values);
    this.formErrors.clear();
    if (!body) {
      this.hint.set('patients.search.empty');
      return;
    }
    this.hint.set(null);
    this.loading.set(true);
    this.api.search(body).subscribe({
      next: (rows) => {
        this.results.set(rows);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errors.handle(error, { codeFields: this.searchCodeFields() });
      },
    });
  }

  protected newProvisional(): void {
    this.dialogs.open<ProvisionalDialogResult>(ProvisionalDialog).closed.subscribe((created) => {
      if (created) {
        // Show the new Provisional with its badge (LLD-PAT-01 §3.6): search by its mobile.
        this.form.patchValue({ kind: 'mobile', mobile: created.mobile });
        this.search();
      }
    });
  }

  protected name(row: PatientSummary): string {
    return (this.ar() ? row.fullNameAr : row.fullNameEn) ?? row.fullNameAr ?? row.fullNameEn ?? '';
  }

  protected otherName(row: PatientSummary): string | null {
    const other = this.ar() ? row.fullNameEn : row.fullNameAr;
    return other && other !== this.name(row) ? other : null;
  }

  protected tone(status: PatientStatus): ClgBadgeTone {
    return STATUS_TONES[status] ?? 'neutral';
  }

  /** Server codes shown under the field they belong to. */
  private searchCodeFields(): Readonly<Record<string, string>> {
    return {
      'patient.national-id-invalid': 'nationalId',
      'patient.passport-invalid': 'passportNumber',
      'patient.passport-nationality-required': 'nationality',
      'patient.nationality-invalid': 'nationality',
      'patient.mrn-invalid': 'mrn',
      'patient.mobile-invalid': 'mobile',
      'patient.name-ar-invalid': 'nameAr',
      'patient.date-of-birth-without-name': 'dateOfBirth',
    };
  }
}
