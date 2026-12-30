import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgBadgeTone,
  ClgButton,
  ClgDialogService,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
  ClgSelect,
  ClgSelectOption,
  ClgTable,
  ClgTableColumn,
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
    ClgAlert,
    ClgTable,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.doctors.title" />

      <!-- One toolbar: search, the filters (hidden while a search is shown), New doctor. -->
      <div class="flex flex-wrap items-end gap-3" data-testid="list-toolbar">
        <form
          class="flex w-full flex-wrap items-end gap-2 sm:w-auto"
          role="search"
          (submit)="$event.preventDefault(); runSearch()"
        >
          <div class="relative flex w-full flex-col gap-1 sm:w-80">
            <label class="text-sm font-medium text-ink-700" for="doctor-search">
              {{ 'admin.doctors.search.label' | transloco }}
            </label>
            <input
              id="doctor-search"
              type="search"
              autocomplete="off"
              class="min-h-10 rounded-md border border-ink-300 bg-surface py-2 ps-9 pe-3 text-sm text-ink-900 placeholder:text-ink-500 focus-visible:outline-2 focus-visible:outline-forest-700"
              data-testid="search-input"
              [placeholder]="'admin.doctors.search.placeholder' | transloco"
              [value]="searchText()"
              (input)="searchText.set($any($event.target).value)"
            />
            <svg
              class="pointer-events-none absolute start-3 bottom-3 size-4 text-ink-500"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fill-rule="evenodd"
                d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
                clip-rule="evenodd"
              />
            </svg>
          </div>
          <button clgButton type="submit" data-testid="search">
            {{ 'admin.doctors.search.go' | transloco }}
          </button>
          @if (searching()) {
            <button
              clgButton
              variant="ghost"
              type="button"
              data-testid="clear-search"
              (click)="clearSearch()"
            >
              {{ 'admin.doctors.search.clear' | transloco }}
            </button>
          }
        </form>

        @if (!searching()) {
          <clg-select
            class="w-full sm:w-40"
            labelKey="admin.doctors.filters.status"
            field="filterActive"
            [options]="activeOptions"
            [formControl]="filterActive"
          />
          <clg-select
            class="w-full sm:w-48"
            labelKey="admin.doctors.fields.specialty"
            placeholderKey="admin.doctors.filters.all"
            field="filterSpecialty"
            [options]="specialtyOptions()"
            [formControl]="filterSpecialty"
          />
          <clg-select
            class="w-full sm:w-48"
            labelKey="admin.doctors.filters.center"
            placeholderKey="admin.doctors.filters.all"
            field="filterCenter"
            [options]="centerOptions()"
            [formControl]="filterCenter"
          />
        }

        <a clgButton variant="primary" class="ms-auto" routerLink="new" data-testid="new-doctor">
          {{ 'admin.doctors.new' | transloco }}
        </a>
      </div>

      @if (loading() && doctors().length === 0) {
        <div
          class="overflow-hidden rounded-lg border border-ink-200 bg-surface shadow-sm"
          aria-hidden="true"
          data-testid="list-skeleton"
        >
          <div class="h-10 border-b border-ink-200 bg-ink-50"></div>
          @for (row of skeletonRows; track row) {
            <div
              class="flex items-center gap-6 border-t border-ink-200 px-4 py-3.5 first:border-t-0"
            >
              <div
                class="h-3 w-40 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
              ></div>
              <div
                class="h-3 w-24 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
              ></div>
              <div
                class="h-3 flex-1 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
              ></div>
            </div>
          }
        </div>
      } @else {
        @if (loading()) {
          <clg-progress-bar />
        }
        @if (doctors().length === 0) {
          @if (searching()) {
            <clg-empty-state titleKey="admin.doctors.search.none">
              <button type="button" clgButton class="mt-2" (click)="clearSearch()">
                {{ 'admin.doctors.search.clear' | transloco }}
              </button>
            </clg-empty-state>
          } @else {
            <clg-empty-state titleKey="admin.doctors.empty">
              <a clgButton variant="primary" class="mt-2" routerLink="new">
                {{ 'admin.doctors.new' | transloco }}
              </a>
            </clg-empty-state>
          }
        } @else {
          <clg-table [columns]="columns" [rows]="doctors()" [trackBy]="trackById">
            <ng-template #cell let-d let-column="column">
              @switch (column.key) {
                @case ('fullNameEn') {
                  <span class="flex flex-col gap-1.5" data-testid="doctor-row">
                    <!-- The name opens the doctor; the link covers the whole row. -->
                    <a
                      class="font-semibold text-forest-700 underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-forest-700"
                      [class.text-ink-600]="!d.active"
                      data-testid="edit-doctor"
                      [routerLink]="d.id"
                    >
                      <span data-testid="doctor-name">{{
                        lang() === 'ar' ? d.fullNameAr : d.fullNameEn
                      }}</span>
                    </a>
                    @if (rowErrors()[d.id]; as message) {
                      <clg-alert class="relative z-10 max-w-md" data-testid="row-error">{{
                        message
                      }}</clg-alert>
                    }
                  </span>
                }
                @case ('specialty') {
                  {{ name(d.specialty) }}
                }
                @case ('title') {
                  {{ 'admin.doctors.titles.' + d.title | transloco }}
                }
                @case ('centers') {
                  @for (c of d.centers; track c.id; let last = $last) {
                    <span [class.line-through]="!c.active" [class.text-ink-500]="!c.active">{{
                      name(c)
                    }}</span>
                    @if (!last) {
                      <span class="text-ink-400" aria-hidden="true"> · </span>
                    }
                  } @empty {
                    <span class="text-ink-400">—</span>
                  }
                }
                @case ('nationalIdMasked') {
                  <span class="font-mono" dir="ltr" data-testid="masked-id">{{
                    d.nationalIdMasked
                  }}</span>
                }
                @case ('loginStatus') {
                  <clg-badge [tone]="badge(d.loginStatus)" data-testid="login-status">
                    {{ 'admin.doctors.login.' + d.loginStatus | transloco }}
                  </clg-badge>
                }
                @case ('active') {
                  <clg-badge [tone]="d.active ? 'success' : 'neutral'">
                    {{ (d.active ? 'admin.status.active' : 'admin.status.inactive') | transloco }}
                  </clg-badge>
                }
                @case ('id') {
                  <!-- Above the row link, so it opens its own menu. -->
                  <button
                    type="button"
                    class="relative z-10 inline-flex size-9 items-center justify-center rounded-md text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700 aria-expanded:bg-ink-100"
                    data-testid="row-actions"
                    [attr.aria-label]="
                      'admin.moreActions'
                        | transloco: { name: lang() === 'ar' ? d.fullNameAr : d.fullNameEn }
                    "
                    [cdkMenuTriggerFor]="rowMenu"
                    [cdkMenuTriggerData]="{ $implicit: d.id }"
                    [cdkMenuPosition]="menuPosition"
                  >
                    <svg class="size-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path
                        d="M3 10a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Zm5.5 0a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0ZM15.5 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"
                      />
                    </svg>
                  </button>
                }
              }
            </ng-template>
          </clg-table>

          @if (totalPages() > 1) {
            <nav class="flex items-center justify-end gap-3 text-sm">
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
      }
    </section>

    <!-- The row menu: every action but Edit, Deactivate last and set apart. -->
    <!-- Gets the row id only: the CDK keeps the data of the first opening, so the menu
         reads the current row (e.g. Reactivate right after a Deactivate). -->
    <ng-template #rowMenu let-id>
      @if (rowById(id); as d) {
        <div
          cdkMenu
          class="flex w-56 flex-col rounded-lg border border-ink-200 bg-surface p-1.5 text-ink-800 shadow-lg"
          data-testid="row-menu"
        >
          <button
            type="button"
            cdkMenuItem
            class="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            data-testid="show-id"
            (cdkMenuItemTriggered)="showId(d)"
          >
            {{ 'admin.doctors.showId.button' | transloco }}
          </button>
          @if (d.active) {
            <button
              type="button"
              cdkMenuItem
              class="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              data-testid="assign-centers"
              (cdkMenuItemTriggered)="assign(d)"
            >
              {{ 'admin.doctors.assign.button' | transloco }}
            </button>
          }
          @if (d.active && d.loginStatus !== 'DISABLED') {
            <button
              type="button"
              cdkMenuItem
              class="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              data-testid="resend-invite"
              [cdkMenuItemDisabled]="busy() === d.id"
              (cdkMenuItemTriggered)="resendInvite(d)"
            >
              {{ 'admin.doctors.resendInvite' | transloco }}
            </button>
          }
          <div class="my-1 border-t border-ink-200" role="separator"></div>
          <button
            type="button"
            cdkMenuItem
            class="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            [class.text-danger-700]="d.active"
            [class.text-ink-800]="!d.active"
            data-testid="toggle-doctor"
            [cdkMenuItemDisabled]="busy() === d.id"
            (cdkMenuItemTriggered)="toggle(d)"
          >
            {{ (d.active ? 'admin.doctors.deactivate' : 'admin.doctors.reactivate') | transloco }}
          </button>
        </div>
      }
    </ng-template>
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
  protected readonly columns: readonly ClgTableColumn<Doctor>[] = [
    { key: 'fullNameEn', headerKey: 'admin.doctors.fields.name' },
    { key: 'specialty', headerKey: 'admin.doctors.fields.specialty' },
    { key: 'title', headerKey: 'admin.doctors.fields.title' },
    { key: 'centers', headerKey: 'admin.doctors.fields.centers' },
    { key: 'nationalIdMasked', headerKey: 'admin.doctors.fields.nationalId', nowrap: true },
    { key: 'loginStatus', headerKey: 'admin.doctors.fields.loginStatus', nowrap: true },
    { key: 'active', headerKey: 'admin.fields.status', nowrap: true },
    { key: 'id', headerKey: 'admin.doctors.actions', align: 'end', hiddenHeader: true },
  ];
  protected rowById(id: string): Doctor | undefined {
    return this.doctors().find((row) => row.id === id);
  }

  protected readonly trackById = (d: Doctor): string => d.id;
  protected readonly skeletonRows = [1, 2, 3, 4, 5];
  /** The row menu opens under its button, aligned to the end edge. */
  protected readonly menuPosition: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
  ];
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
