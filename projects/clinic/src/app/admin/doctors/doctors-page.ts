import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBadge,
  ClgBadgeTone,
  ClgButton,
  ClgDialogService,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
  ClgSelect,
  ClgSelectOption,
  ToastService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable, forkJoin } from 'rxjs';

import { AdminCentersApi, AdminSpecialtiesApi, DoctorsApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import {
  Center,
  Doctor,
  DoctorFilters,
  DoctorSearchRequest,
  LoginStatus,
  Page,
  Specialty,
} from '../admin.models';
import { localName } from '../format';
import {
  AssignCentersDialog,
  DeactivateDoctorDialog,
  DoctorDialogData,
  ShowIdDialog,
} from './doctor-dialogs';

const PAGE_SIZE = 20;

/** Badge colours of the login status (§5.4). */
const LOGIN_BADGES: Readonly<Record<LoginStatus, ClgBadgeTone>> = {
  PENDING: 'warning',
  INVITED: 'info',
  FAILED: 'danger',
  DISABLED: 'neutral',
};

/**
 * What the search box means: 14 digits = National ID, 1–8 digits = syndicate no., else a name.
 * Sent in a POST body, never the URL.
 */
export function searchCriteria(text: string): DoctorSearchRequest | null {
  const value = text.trim();
  if (!value) {
    return null;
  }
  if (/^[0-9]{14}$/.test(value)) {
    return { nationalId: value };
  }
  if (/^[0-9]{1,8}$/.test(value)) {
    return { syndicateNo: value };
  }
  return { name: value };
}

/** Org Admin: doctors (LLD-TA-01 §5.5, §14.2, UC-7–UC-10). Never deleted: deactivated. */
@Component({
  selector: 'app-doctors-page',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    RouterLink,
    ClgBadge,
    ClgButton,
    ClgEmptyState,
    ClgPageHeader,
    ClgProgressBar,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-6xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.doctors.title">
        <a
          clgButton
          clgPageHeaderActions
          variant="primary"
          routerLink="new"
          data-testid="new-doctor"
        >
          {{ 'admin.doctors.new' | transloco }}
        </a>
      </clg-page-header>

      <form
        class="flex flex-wrap items-end gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
        role="search"
        (submit)="$event.preventDefault(); runSearch()"
      >
        <div class="flex min-w-64 flex-1 flex-col gap-1">
          <label class="text-sm font-medium text-ink-700" for="doctor-search">
            {{ 'admin.doctors.search.label' | transloco }}
          </label>
          <input
            id="doctor-search"
            type="search"
            autocomplete="off"
            class="rounded-md border border-ink-300 bg-surface px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus-visible:outline-2 focus-visible:outline-forest-700"
            data-testid="search-input"
            [placeholder]="'admin.doctors.search.placeholder' | transloco"
            [value]="searchText()"
            (input)="searchText.set($any($event.target).value)"
          />
        </div>
        <button clgButton type="submit" data-testid="search">
          {{ 'admin.doctors.search.go' | transloco }}
        </button>
        @if (searching()) {
          <button clgButton type="button" data-testid="clear-search" (click)="clearSearch()">
            {{ 'admin.doctors.search.clear' | transloco }}
          </button>
        }
      </form>

      @if (!searching()) {
        <div class="grid gap-3 sm:grid-cols-3">
          <clg-select
            labelKey="admin.doctors.filters.status"
            field="filterActive"
            [options]="activeOptions"
            [formControl]="filterActive"
          />
          <clg-select
            labelKey="admin.doctors.fields.specialty"
            placeholderKey="admin.doctors.filters.all"
            field="filterSpecialty"
            [options]="specialtyOptions()"
            [formControl]="filterSpecialty"
          />
          <clg-select
            labelKey="admin.doctors.filters.center"
            placeholderKey="admin.doctors.filters.all"
            field="filterCenter"
            [options]="centerOptions()"
            [formControl]="filterCenter"
          />
        </div>
      }

      @if (loading()) {
        <clg-progress-bar />
      }
      @if (!loading() && doctors().length === 0) {
        <clg-empty-state
          [titleKey]="searching() ? 'admin.doctors.search.none' : 'admin.doctors.empty'"
        />
      } @else {
        <div class="overflow-x-auto rounded-lg border border-ink-200 bg-surface shadow-sm">
          <table class="w-full text-sm">
            <thead class="bg-ink-50 text-start text-ink-700">
              <tr>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.doctors.fields.name' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.doctors.fields.specialty' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.doctors.fields.title' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.doctors.fields.centers' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.doctors.fields.nationalId' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.doctors.fields.loginStatus' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.fields.status' | transloco }}
                </th>
                <th class="px-3 py-2">
                  <span class="sr-only">{{ 'admin.doctors.actions' | transloco }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              @for (d of doctors(); track d.id) {
                <tr
                  class="border-t border-ink-200 align-top hover:bg-forest-50/60"
                  [class.opacity-70]="!d.active"
                  data-testid="doctor-row"
                >
                  <td class="px-3 py-2 font-medium text-ink-900" data-testid="doctor-name">
                    {{ lang() === 'ar' ? d.fullNameAr : d.fullNameEn }}
                  </td>
                  <td class="px-3 py-2">{{ name(d.specialty) }}</td>
                  <td class="px-3 py-2">{{ 'admin.doctors.titles.' + d.title | transloco }}</td>
                  <td class="px-3 py-2">
                    @for (c of d.centers; track c.id; let last = $last) {
                      <span [class.line-through]="!c.active">{{ name(c) }}</span>
                      @if (!last) {
                        <span>، </span>
                      }
                    } @empty {
                      <span class="text-ink-400">—</span>
                    }
                  </td>
                  <td class="px-3 py-2 font-mono" dir="ltr" data-testid="masked-id">
                    {{ d.nationalIdMasked }}
                  </td>
                  <td class="px-3 py-2">
                    <clg-badge [tone]="badge(d.loginStatus)" data-testid="login-status">
                      {{ 'admin.doctors.login.' + d.loginStatus | transloco }}
                    </clg-badge>
                  </td>
                  <td class="px-3 py-2">
                    <clg-badge [tone]="d.active ? 'success' : 'neutral'">
                      {{ (d.active ? 'admin.status.active' : 'admin.status.inactive') | transloco }}
                    </clg-badge>
                  </td>
                  <td class="px-3 py-2">
                    <div class="flex flex-wrap justify-end gap-x-3 gap-y-1">
                      <a
                        class="font-medium text-forest-700 hover:underline"
                        data-testid="edit-doctor"
                        [routerLink]="d.id"
                      >
                        {{ 'admin.actions.edit' | transloco }}
                      </a>
                      <button
                        type="button"
                        class="font-medium text-forest-700 hover:underline"
                        data-testid="show-id"
                        (click)="showId(d)"
                      >
                        {{ 'admin.doctors.showId.button' | transloco }}
                      </button>
                      @if (d.active) {
                        <button
                          type="button"
                          class="font-medium text-forest-700 hover:underline"
                          data-testid="assign-centers"
                          (click)="assign(d)"
                        >
                          {{ 'admin.doctors.assign.button' | transloco }}
                        </button>
                      }
                      @if (d.active && d.loginStatus !== 'DISABLED') {
                        <button
                          type="button"
                          class="font-medium text-forest-700 hover:underline"
                          data-testid="resend-invite"
                          [disabled]="busy() === d.id"
                          (click)="resendInvite(d)"
                        >
                          {{ 'admin.doctors.resendInvite' | transloco }}
                        </button>
                      }
                      <button
                        type="button"
                        class="font-medium hover:underline"
                        [class]="d.active ? 'text-danger-700' : 'text-forest-700'"
                        data-testid="toggle-doctor"
                        [disabled]="busy() === d.id"
                        (click)="toggle(d)"
                      >
                        {{
                          (d.active ? 'admin.doctors.deactivate' : 'admin.doctors.reactivate')
                            | transloco
                        }}
                      </button>
                    </div>
                    @if (rowErrors()[d.id]; as message) {
                      <p
                        class="mt-2 rounded-md border-s-4 border-gold-500 bg-gold-50 px-3 py-2 text-ink-900"
                        role="alert"
                        data-testid="row-error"
                      >
                        {{ message }}
                      </p>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (totalPages() > 1) {
          <nav class="flex items-center justify-center gap-3 text-sm">
            <button clgButton type="button" [disabled]="page() === 0" (click)="go(page() - 1)">
              {{ 'admin.previous' | transloco }}
            </button>
            <span>{{ 'admin.page' | transloco: { page: page() + 1, total: totalPages() } }}</span>
            <button
              clgButton
              type="button"
              [disabled]="page() + 1 >= totalPages()"
              (click)="go(page() + 1)"
            >
              {{ 'admin.next' | transloco }}
            </button>
          </nav>
        }
      }
    </section>
  `,
})
export class DoctorsPage {
  private readonly api = inject(DoctorsApi);
  private readonly specialtiesApi = inject(AdminSpecialtiesApi);
  private readonly centersApi = inject(AdminCentersApi);
  private readonly errors = inject(AdminErrors);
  private readonly dialogs = inject(ClgDialogService);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(false);
  protected readonly doctors = signal<Doctor[]>([]);
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly busy = signal<string | null>(null);
  protected readonly rowErrors = signal<Readonly<Record<string, string>>>({});
  private readonly specialties = signal<Specialty[]>([]);
  private readonly centers = signal<Center[]>([]);

  protected readonly searchText = signal('');
  /** The search being shown; null = the filtered list. Component state only. */
  private readonly criteria = signal<DoctorSearchRequest | null>(null);
  protected readonly searching = computed(() => this.criteria() !== null);
  private readonly filters = signal<DoctorFilters>({ active: true });
  protected readonly filterActive = new FormControl('true', { nonNullable: true });
  protected readonly filterSpecialty = new FormControl('', { nonNullable: true });
  protected readonly filterCenter = new FormControl('', { nonNullable: true });

  protected readonly lang = computed(() => this.language.language());
  protected readonly activeOptions: ClgSelectOption[] = [
    { value: 'true', labelKey: 'admin.status.active' },
    { value: 'false', labelKey: 'admin.status.inactive' },
    { value: '', labelKey: 'admin.doctors.filters.all' },
  ];
  protected readonly specialtyOptions = computed<ClgSelectOption[]>(() =>
    this.specialties().map((s) => ({ value: s.id, label: localName(s, this.lang()) })),
  );
  protected readonly centerOptions = computed<ClgSelectOption[]>(() =>
    this.centers().map((c) => ({ value: c.id, label: localName(c, this.lang()) })),
  );

  constructor() {
    forkJoin([this.specialtiesApi.list(), this.centersApi.list(0, 100)]).subscribe({
      next: ([specialties, centers]) => {
        this.specialties.set(specialties);
        this.centers.set(centers.content);
      },
    });
    this.filterActive.valueChanges.subscribe((v) => this.setFilter('active', v));
    this.filterSpecialty.valueChanges.subscribe((v) => this.setFilter('specialty', v));
    this.filterCenter.valueChanges.subscribe((v) => this.setFilter('center', v));
    this.load();
  }

  load(): void {
    const criteria = this.criteria();
    const call: Observable<Page<Doctor>> = criteria
      ? this.api.search(criteria, this.page(), PAGE_SIZE)
      : this.api.list(this.filters(), this.page(), PAGE_SIZE);
    this.loading.set(true);
    call.subscribe({
      next: (result) => {
        this.doctors.set(result.content);
        this.totalPages.set(result.totalPages);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (criteria) {
          this.errors.handle(error);
        }
      },
    });
  }

  protected runSearch(): void {
    const criteria = searchCriteria(this.searchText());
    if (!criteria) {
      this.clearSearch();
      return;
    }
    this.criteria.set(criteria);
    this.page.set(0);
    this.load();
  }

  protected clearSearch(): void {
    this.searchText.set('');
    this.criteria.set(null);
    this.page.set(0);
    this.load();
  }

  private setFilter(kind: 'active' | 'specialty' | 'center', value: string): void {
    const next = { ...this.filters() };
    if (kind === 'active') {
      next.active = value === '' ? undefined : value === 'true';
    } else if (kind === 'specialty') {
      next.specialtyId = value || undefined;
    } else {
      next.centerId = value || undefined;
    }
    this.filters.set(next);
    this.page.set(0);
    this.load();
  }

  protected go(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected name(item: { nameAr: string; nameEn: string }): string {
    return localName(item, this.lang());
  }

  protected badge(status: LoginStatus): ClgBadgeTone {
    return LOGIN_BADGES[status];
  }

  protected showId(doctor: Doctor): void {
    const data: DoctorDialogData = { doctor };
    this.dialogs.open<void>(ShowIdDialog, { data });
  }

  protected assign(doctor: Doctor): void {
    const data: DoctorDialogData = { doctor };
    this.dialogs
      .open<boolean>(AssignCentersDialog, { data })
      .closed.subscribe((changed) => changed && this.load());
  }

  protected toggle(doctor: Doctor): void {
    if (!doctor.active) {
      this.run(doctor, this.api.reactivate(doctor.id));
      return;
    }
    const data: DoctorDialogData = { doctor };
    this.dialogs
      .open<boolean>(DeactivateDoctorDialog, { data })
      .closed.subscribe((ok) => ok && this.run(doctor, this.api.deactivate(doctor.id)));
  }

  protected resendInvite(doctor: Doctor): void {
    this.setRowError(doctor.id, null);
    this.busy.set(doctor.id);
    this.api.resendInvite(doctor.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.toasts.success('admin.doctors.inviteRequested');
      },
      error: (error: unknown) => this.failed(doctor, error),
    });
  }

  private run(doctor: Doctor, call: Observable<Doctor>): void {
    this.setRowError(doctor.id, null);
    this.busy.set(doctor.id);
    call.subscribe({
      next: (saved) => {
        this.busy.set(null);
        this.doctors.update((list) => list.map((d) => (d.id === saved.id ? saved : d)));
      },
      error: (error: unknown) => this.failed(doctor, error),
    });
  }

  private failed(doctor: Doctor, error: unknown): void {
    this.busy.set(null);
    const result = this.errors.handle(error, { inline: true });
    if (result.message) {
      this.setRowError(doctor.id, result.message);
    }
  }

  private setRowError(id: string, message: string | null): void {
    const next = { ...this.rowErrors() };
    if (message) {
      next[id] = message;
    } else {
      delete next[id];
    }
    this.rowErrors.set(next);
  }
}
