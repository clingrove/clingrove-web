import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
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
  ClgPagination,
  CLG_PAGE_SIZES,
  ClgProgressBar,
  ClgSelect,
  ClgSelectOption,
  ClgTable,
  ClgTableColumn,
  FormErrorsService,
  toNationalPhone,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subscription } from 'rxjs';

import { AdminErrors } from '../admin/admin-errors';
import { RECEPTIONIST } from '../menu';
import { PatientsApi } from './patients-api';
import {
  PatientSearchRequest,
  PatientSearchResult,
  PatientStatus,
  PatientSummary,
} from './patients.models';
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
  name: string;
  dateOfBirth: string;
}

/** Status badge tone: Provisional needs completing, Registered is active, Inactive is muted. */
export const STATUS_TONES: Readonly<Record<PatientStatus, ClgBadgeTone>> = {
  PROVISIONAL: 'warning',
  REGISTERED: 'success',
  INACTIVE: 'neutral',
};

/** Any Arabic letter (not digits or punctuation): the name is searched as nameAr. */
const ARABIC_LETTER = /(?=\p{Script=Arabic})\p{L}/u;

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
      // Arabic letters: nameAr; otherwise (Latin): nameEn. dateOfBirth stays optional for both.
      const name = values.name.trim().replace(/\s+/g, ' ');
      if (!name) {
        return null;
      }
      const key: PatientSearchRequest = ARABIC_LETTER.test(name)
        ? { nameAr: name }
        : { nameEn: name };
      return values.dateOfBirth ? { ...key, dateOfBirth: values.dateOfBirth } : key;
    }
  }
}

/**
 * Patients (LLD-PAT-01 §4.4, §4.5): on open, a paged list of the patients of the user's centers
 * (search with paging only); a search with a key replaces it (org-wide for a receptionist). Both
 * page with ClgPagination; a new search starts at page 0. Receptionists and doctors search; only
 * receptionists add a Provisional patient (§3.4). Search values, paging and results live in this
 * component only: never in the URL, query string, localStorage or sessionStorage (PAT-90 §3,
 * A7-rule).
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
    ClgPagination,
    ClgProgressBar,
    ClgSelect,
    ClgTable,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="patients.listEyebrow" titleKey="patients.title">
        <p class="text-sm text-ink-600" data-testid="patients-hint">
          {{ 'patients.list.hint' | transloco }}
        </p>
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
                labelKey="patients.fields.name"
                field="name"
                dir="auto"
                formControlName="name"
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
        <button clgButton type="submit" data-testid="search">
          {{ 'patients.search.go' | transloco }}
        </button>
        @if (searching()) {
          <button clgButton variant="ghost" type="button" data-testid="clear" (click)="clear()">
            {{ 'patients.search.clear' | transloco }}
          </button>
        }
      </form>

      @if (hint()) {
        <p class="text-sm text-ink-600" role="status" data-testid="search-hint">
          {{ hint()! | transloco }}
        </p>
      }
      @if (loading()) {
        <clg-progress-bar />
      }
      @if (failed()) {
        <clg-empty-state titleKey="patients.list.failed" data-testid="load-failed">
          <button clgButton type="button" data-testid="retry" (click)="retry()">
            {{ 'patients.list.retry' | transloco }}
          </button>
        </clg-empty-state>
      } @else if (result(); as shown) {
        @if (shown.content.length === 0) {
          <clg-empty-state
            data-testid="no-results"
            [titleKey]="searching() ? 'patients.search.none' : 'patients.list.none'"
          />
        } @else {
          <clg-table [columns]="columns" [rows]="shown.content" [trackBy]="trackById">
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
          <clg-pagination
            [page]="page()"
            [size]="size()"
            [totalElements]="shown.totalElements"
            [totalPages]="shown.totalPages"
            (pageChange)="goTo($event)"
            (sizeChange)="resize($event)"
          />
        }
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
  /** The request in flight; cancelled when the user pages or searches again. */
  private request: Subscription | null = null;
  /** The last page asked for, for Retry. */
  private attempt: { key: PatientSearchRequest | null; page: number } = { key: null, page: 0 };

  readonly form = new FormGroup({
    kind: new FormControl<PatientSearchKind>('nationalId', { nonNullable: true }),
    nationalId: new FormControl('', { nonNullable: true }),
    passportNumber: new FormControl('', { nonNullable: true }),
    nationality: new FormControl('', { nonNullable: true }),
    mrn: new FormControl('', { nonNullable: true }),
    mobile: new FormControl('', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true }),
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
  /** null until the first page arrives; then the last page. */
  protected readonly result = signal<PatientSearchResult | null>(null);
  protected readonly failed = signal(false);
  /** The key of the shown list: null for the default list (the user's centers). */
  private readonly key = signal<PatientSearchRequest | null>(null);
  protected readonly searching = computed(() => this.key() !== null);
  protected readonly page = signal(0);
  protected readonly size = signal(CLG_PAGE_SIZES[0]);
  protected readonly hint = signal<string | null>(null);
  /** Doctors only read (PAT-90 §5): no New provisional. */
  protected readonly canCreate = computed(() => this.auth.roles().includes(RECEPTIONIST));
  protected readonly ar = () => this.language.language() === 'ar';

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    // Coming back from Register (registered, or "Open" on the duplicate card): show that patient.
    const pending = this.handoff.takeSearch();
    if (pending?.mrn) {
      this.form.patchValue({ kind: 'mrn', mrn: pending.mrn });
      this.search();
    } else {
      this.load(null, 0);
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

  /** A new search always starts at page 0. */
  search(): void {
    const values = this.form.getRawValue();
    const body = searchRequest(values.kind, values);
    this.formErrors.clear();
    if (!body) {
      this.hint.set('patients.search.empty');
      return;
    }
    this.hint.set(null);
    this.load(body, 0);
  }

  /** Back to the default list of the user's centers, page 0. */
  protected clear(): void {
    const kind = this.form.controls.kind.value;
    this.form.reset({ kind });
    this.formErrors.clear();
    this.hint.set(null);
    this.load(null, 0);
  }

  protected goTo(page: number): void {
    this.load(this.key(), page);
  }

  protected resize(size: number): void {
    this.size.set(size);
    this.load(this.key(), 0);
  }

  protected retry(): void {
    this.load(this.attempt.key, this.attempt.page);
  }

  /** Loads one page; a request still in flight is cancelled first. */
  private load(key: PatientSearchRequest | null, page: number): void {
    this.request?.unsubscribe();
    this.attempt = { key, page };
    this.loading.set(true);
    // The pager moves at once, so a second click asks for the page after it; the key changes
    // only with what is shown, so paging keeps the shown list.
    const previousPage = this.page();
    this.page.set(page);
    const show = () => this.key.set(key);
    this.request = this.api.search(key ?? {}, { page, size: this.size() }).subscribe({
      next: (result) => {
        show();
        this.failed.set(false);
        this.result.set(result);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        const shown = this.errors.handle(error, { codeFields: this.searchCodeFields() });
        // A bad key stays on its field with the last list; anything else replaces the list.
        if (shown.onField) {
          this.page.set(previousPage);
        } else {
          show();
          this.result.set(null);
          this.failed.set(true);
        }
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
      'patient.name-ar-invalid': 'name',
      'patient.name-en-invalid': 'name',
      'patient.date-of-birth-without-name': 'dateOfBirth',
    };
  }
}
