import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  CLG_PAGE_SIZES,
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgCheckChip,
  ClgDialogService,
  ClgEmptyState,
  ClgInput,
  ClgMultiSelect,
  ClgMultiSelectGroup,
  ClgPageHeader,
  ClgPagination,
  ClgProgressBar,
  ClgSelect,
  ClgSelectOption,
  ClgTable,
  ClgTableColumn,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  Observable,
  Subject,
  Subscription,
  catchError,
  map,
  of,
  startWith,
  switchMap,
  timer,
} from 'rxjs';

import { TODAY, dateLabel } from '../configuration/closed-dates';
import { rangeText } from '../configuration/week-hours';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import {
  AppointmentDetailsStatus,
  AppointmentListQuery,
  AppointmentPage,
  AppointmentType,
  CancelReason,
  LocalDate,
  ScheduleDoctor,
  ScheduleSpecialty,
} from '../data/scheduler.models';
import { openAppointmentDetails } from '../schedule/appointment-details-dialog';
import { appointmentSearch } from '../schedule/appointment-search';
import { RebookingBadge } from '../schedule/rebooking-badge';
import { ScheduleAccess } from '../schedule/schedule-access';
import {
  AppointmentFilters,
  AppointmentFiltersStorage,
  LIST_STATUSES,
  rangeProblem,
} from './appointment-filters';

/** Typing pauses this long before a request. */
export const PATIENT_PAUSE_MS = 300;

/** On the control that opens an appointment: where the focus goes back to. */
const ID_ATTRIBUTE = 'data-appointment-id';

type ListState = { kind: 'loading' } | { kind: 'failed' } | { kind: 'done'; page: AppointmentPage };

/** One appointment in words. Never a visit reason, and of the mobile only its last three digits. */
interface Row {
  id: string;
  date: string;
  time: string;
  patient: string;
  mobileLast3: string;
  doctor: string;
  specialty: string;
  type: string;
  status: AppointmentDetailsStatus;
  walkIn: boolean;
  needsRebooking: boolean;
  /** Only of a cancelled appointment. */
  cancelReason?: CancelReason;
}

/**
 * The appointments of one center as a list: a receptionist sees those of their own centers, a
 * doctor only their own and reads only; the server decides both. A row opens the details dialog of
 * the schedule page. This page only lists and opens.
 *
 * The typed patient name or mobile goes into the body of the request and lives in this component
 * only: never in the URL, the history or storage. The other filters (IDs, dates, statuses) are kept
 * for the browser session.
 */
@Component({
  selector: 'clg-appointments-page',
  imports: [
    ClgAlert,
    ClgBadge,
    ClgButton,
    ClgCheckChip,
    ClgEmptyState,
    ClgInput,
    ClgMultiSelect,
    ClgPageHeader,
    ClgPagination,
    ClgProgressBar,
    ClgSelect,
    ClgTable,
    FormsModule,
    NgTemplateOutlet,
    ReactiveFormsModule,
    RebookingBadge,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The details dialog asks it what the user may do.
  providers: [ScheduleAccess],
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="scheduler.eyebrow" titleKey="scheduler.appointments.title" />
      @if (centers(); as list) {
        @if (list.length === 0) {
          <clg-empty-state data-testid="no-centers" titleKey="scheduler.configuration.noCenters" />
        } @else {
          <div
            class="flex flex-wrap items-end gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
            role="search"
            data-testid="appointment-filters"
          >
            @if (access.picksCenter(list.length)) {
              <div class="w-full sm:w-56">
                <clg-select
                  labelKey="scheduler.configuration.centerPicker"
                  data-testid="filter-center"
                  [options]="centerOptions()"
                  [ngModel]="filters().centerId"
                  (ngModelChange)="setCenter($event)"
                />
              </div>
            }
            <div class="w-full min-w-0 sm:w-44">
              <clg-input
                type="date"
                labelKey="scheduler.appointments.from"
                data-testid="filter-from"
                [ngModel]="filters().from"
                (ngModelChange)="change({ from: $event })"
              />
            </div>
            <div class="w-full min-w-0 sm:w-44">
              <clg-input
                type="date"
                labelKey="scheduler.appointments.to"
                data-testid="filter-to"
                [ngModel]="filters().to"
                (ngModelChange)="change({ to: $event })"
              />
            </div>
            @if (choosesDoctors() && doctorGroups().length) {
              <clg-multi-select
                class="w-full sm:w-56"
                labelKey="scheduler.schedule.doctors.label"
                allKey="scheduler.schedule.doctors.all"
                data-testid="filter-doctors"
                [groups]="doctorGroups()"
                [value]="tickedDoctors()"
                (valueChange)="setDoctors($event)"
              />
            }
            <div class="w-full min-w-0 sm:min-w-64 sm:flex-1">
              <clg-input
                dir="auto"
                labelKey="scheduler.appointments.patient"
                hintKey="scheduler.appointments.patientHint"
                data-testid="filter-patient"
                [formControl]="patient"
              />
            </div>
            <fieldset class="flex w-full flex-wrap items-center gap-2">
              <legend class="mb-1 text-sm font-medium text-ink-800">
                {{ 'scheduler.appointments.status' | transloco }}
              </legend>
              @for (status of statuses; track status) {
                <label clgCheckChip>
                  <input
                    type="checkbox"
                    data-testid="filter-status"
                    [attr.data-status]="status"
                    [checked]="filters().statuses.includes(status)"
                    (change)="toggleStatus(status, $event)"
                  />
                  <span>{{ 'scheduler.schedule.details.status.' + status | transloco }}</span>
                </label>
              }
              <label clgCheckChip class="sm:ms-auto">
                <input
                  type="checkbox"
                  data-testid="filter-rebooking"
                  [checked]="filters().needsRebooking"
                  (change)="change({ needsRebooking: $any($event.target).checked })"
                />
                <span>{{ 'scheduler.appointments.needsRebooking' | transloco }}</span>
              </label>
            </fieldset>
          </div>

          @if (problem(); as why) {
            <clg-alert data-testid="range-error">
              {{ 'scheduler.appointments.range.' + why | transloco }}
            </clg-alert>
          } @else {
            <div
              class="flex flex-col gap-4 focus-visible:outline-none"
              tabindex="-1"
              data-testid="appointments-results"
              [attr.aria-busy]="loading()"
            >
              @if (loading()) {
                <clg-progress-bar data-testid="appointments-loading" />
              }
              @if (failed()) {
                <clg-empty-state
                  titleKey="scheduler.appointments.failed"
                  data-testid="appointments-error"
                >
                  <button
                    clgButton
                    type="button"
                    data-testid="appointments-retry"
                    (click)="reload()"
                  >
                    {{ 'scheduler.configuration.retry' | transloco }}
                  </button>
                </clg-empty-state>
              } @else if (result(); as shown) {
                @if (shown.items.length === 0) {
                  <clg-empty-state
                    data-testid="appointments-empty"
                    titleKey="scheduler.appointments.none"
                  />
                } @else {
                  <!-- A table where there is room for it; cards on a phone. -->
                  <clg-table
                    class="max-md:hidden md:block"
                    data-testid="appointments-table"
                    [columns]="columns"
                    [rows]="rows()"
                    [trackBy]="trackById"
                  >
                    <ng-template #cell let-row let-column="column">
                      @switch (column.key) {
                        @case ('patient') {
                          <div class="flex flex-col">
                            <!-- The name opens the appointment; the button covers the whole row. -->
                            <button
                              type="button"
                              class="cursor-pointer text-start font-semibold break-words text-forest-800 underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-forest-700"
                              aria-haspopup="dialog"
                              data-testid="open-appointment"
                              [attr.data-appointment-id]="row.id"
                              [attr.aria-label]="'scheduler.appointments.open' | transloco: row"
                              (click)="open(row.id)"
                            >
                              {{ row.patient }}
                            </button>
                            <span class="text-sm text-ink-600" data-testid="appointment-mobile">{{
                              'scheduler.schedule.find.mobile'
                                | transloco: { digits: row.mobileLast3 }
                            }}</span>
                          </div>
                        }
                        @case ('status') {
                          <ng-container *ngTemplateOutlet="marks; context: { $implicit: row }" />
                        }
                        @default {
                          <span [attr.data-testid]="'appointment-' + column.key">{{
                            row[column.key]
                          }}</span>
                        }
                      }
                    </ng-template>
                  </clg-table>
                  <ul class="flex flex-col gap-3 md:hidden" data-testid="appointment-cards">
                    @for (row of rows(); track row.id) {
                      <li>
                        <button
                          type="button"
                          class="flex w-full min-w-0 cursor-pointer flex-col gap-1.5 rounded-lg border border-ink-200 bg-surface p-3 text-start text-sm text-ink-700 shadow-sm hover:bg-forest-50/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700"
                          aria-haspopup="dialog"
                          data-testid="appointment-card"
                          [attr.data-appointment-id]="row.id"
                          (click)="open(row.id)"
                        >
                          <span class="flex flex-wrap gap-x-2 font-semibold text-ink-900">
                            <span>{{ row.date }}</span>
                            <span class="tabular-nums">{{ row.time }}</span>
                          </span>
                          <span class="font-semibold break-words text-forest-800">{{
                            row.patient
                          }}</span>
                          <span class="text-ink-600">{{
                            'scheduler.schedule.find.mobile'
                              | transloco: { digits: row.mobileLast3 }
                          }}</span>
                          <span class="flex flex-wrap gap-x-1.5 break-words">
                            <span>{{ row.doctor }}</span>
                            <span aria-hidden="true">·</span>
                            <span>{{ row.specialty }}</span>
                            <span aria-hidden="true">·</span>
                            <span>{{ row.type }}</span>
                          </span>
                          <ng-container *ngTemplateOutlet="marks; context: { $implicit: row }" />
                        </button>
                      </li>
                    }
                  </ul>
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
            </div>
          }
        }
      } @else if (centersFailed()) {
        <clg-alert data-testid="centers-error">
          {{ 'scheduler.configuration.loadFailed' | transloco }}
        </clg-alert>
        <div>
          <button clgButton type="button" data-testid="retry-centers" (click)="loadCenters()">
            {{ 'scheduler.configuration.retry' | transloco }}
          </button>
        </div>
      } @else {
        <clg-progress-bar />
      }
    </section>

    <!-- The status with its badges; a cancelled appointment also says why. -->
    <ng-template #marks let-row>
      <span class="flex flex-wrap items-center gap-2">
        <clg-badge
          data-testid="appointment-status"
          [attr.data-status]="row.status"
          [tone]="
            row.status === 'ARRIVED' ? 'success' : row.status === 'CANCELLED' ? 'neutral' : 'info'
          "
          >{{ 'scheduler.schedule.details.status.' + row.status | transloco }}</clg-badge
        >
        @if (row.walkIn) {
          <clg-badge data-testid="appointment-walk-in">{{
            'scheduler.schedule.details.walkIn' | transloco
          }}</clg-badge>
        }
        @if (row.needsRebooking) {
          <clg-rebooking-badge data-testid="appointment-rebooking" />
        }
        @if (row.cancelReason) {
          <span class="text-ink-700" data-testid="appointment-cancel-reason">{{
            'scheduler.appointments.cancelReason'
              | transloco
                : {
                    reason:
                      ('scheduler.schedule.details.cancelReason.' + row.cancelReason | transloco),
                  }
          }}</span>
        }
      </span>
    </ng-template>
  `,
})
export class AppointmentsPage {
  private readonly api = inject(SchedulerApi);
  private readonly centersSource = inject(SCHEDULER_CENTERS);
  private readonly userId = inject(SCHEDULER_USER_ID);
  private readonly roles = inject(SCHEDULER_USER_ROLES);
  private readonly storage = inject(AppointmentFiltersStorage);
  private readonly today = inject(TODAY);
  private readonly language = inject(LanguageService);
  private readonly dialogs = inject(ClgDialogService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly access = inject(ScheduleAccess);

  /** null until they are read. */
  protected readonly centers = signal<readonly SchedulerCenter[] | null>(null);
  protected readonly centersFailed = signal(false);
  protected readonly filters = signal<AppointmentFilters>(
    this.storage.read(this.userId(), this.today()),
  );
  /** In memory only: what is typed is a patient's name or mobile. */
  protected readonly patient = new FormControl('', { nonNullable: true });
  /** 0-based. */
  protected readonly page = signal(0);
  protected readonly size = signal(CLG_PAGE_SIZES[0]);

  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  /** null until the first page arrives; then the last page. */
  protected readonly result = signal<AppointmentPage | null>(null);

  /** For the names: an appointment has IDs only. Empty until they are read, or when they cannot be. */
  private readonly doctors = signal<readonly ScheduleDoctor[]>([]);
  private readonly specialties = signal<readonly ScheduleSpecialty[]>([]);
  private readonly types = signal<readonly AppointmentType[]>([]);
  private names?: Subscription;

  /** Every reading of the list; a new one cancels the one before it, so the last request wins. */
  private readonly reads = new Subject<number>();
  private opened = false;
  /** The appointment whose row gets the focus once the list is read again. */
  private focusAfterRead: string | null = null;

  protected readonly statuses = LIST_STATUSES;
  protected readonly columns: readonly ClgTableColumn<Row>[] = [
    { key: 'date', headerKey: 'scheduler.appointments.columns.date', nowrap: true },
    { key: 'time', headerKey: 'scheduler.appointments.columns.time', nowrap: true },
    { key: 'patient', headerKey: 'scheduler.appointments.columns.patient' },
    { key: 'doctor', headerKey: 'scheduler.appointments.columns.doctor' },
    { key: 'specialty', headerKey: 'scheduler.appointments.columns.specialty' },
    { key: 'type', headerKey: 'scheduler.appointments.columns.type' },
    { key: 'status', headerKey: 'scheduler.appointments.columns.status' },
  ];
  protected readonly trackById = (row: Row) => row.id;

  /**
   * Only the desk chooses doctors. A doctor gets their own appointments from the server, also one
   * who is an org admin too, so there is nothing to choose.
   */
  protected readonly choosesDoctors = computed(() => this.roles().includes('RECEPTIONIST'));

  protected readonly problem = computed(() => {
    const { from, to } = this.filters();
    return rangeProblem(from, to);
  });

  protected readonly centerOptions = computed<ClgSelectOption[]>(() =>
    (this.centers() ?? []).map((center) => ({ value: center.id, label: this.named(center) })),
  );

  /** The doctors of the center under their specialties. */
  protected readonly doctorGroups = computed<ClgMultiSelectGroup[]>(() => {
    const doctors = this.doctors();
    return this.specialties()
      .map((specialty) => ({
        label: this.named(specialty),
        options: doctors
          .filter((doctor) => doctor.specialtyId === specialty.id)
          .map((doctor) => ({ value: doctor.id, label: this.named(doctor) })),
      }))
      .filter((group) => group.options.length > 0);
  });

  protected readonly tickedDoctors = computed(
    () => this.filters().doctorIds ?? this.doctors().map((doctor) => doctor.id),
  );

  protected readonly rows = computed<Row[]>(() => {
    const language = this.language.language();
    const doctors = this.doctors();
    const specialties = this.specialties();
    const types = this.types();
    return (this.result()?.items ?? []).map((item) => {
      const doctor = doctors.find(({ id }) => id === item.doctorId);
      return {
        id: item.id,
        date: dateLabel(item.date, language),
        time: rangeText({ from: item.start, to: item.end }),
        patient: this.named({ nameAr: item.patientNameAr, nameEn: item.patientNameEn }),
        mobileLast3: item.mobileLast3,
        doctor: this.named(doctor) || '—',
        specialty: this.named(specialties.find(({ id }) => id === doctor?.specialtyId)) || '—',
        type: this.named(types.find(({ id }) => id === item.typeId)) || '—',
        status: item.status,
        walkIn: item.walkIn,
        needsRebooking: item.needsRebooking,
        cancelReason: item.status === 'CANCELLED' ? item.cancelReason : undefined,
      };
    });
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.names?.unsubscribe());
    this.reads
      .pipe(
        switchMap((pause) => this.read(pause)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.show(state));
    this.patient.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.page.set(0);
      this.reads.next(PATIENT_PAUSE_MS);
    });
    // Without the types only the Type column is empty.
    this.api
      .appointmentTypes()
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(),
      )
      .subscribe((types) => this.types.set(types));
    this.loadCenters();
  }

  protected loadCenters(): void {
    this.centersFailed.set(false);
    this.centersSource.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (centers) => {
        this.centers.set(centers);
        if (centers.length === 0) {
          return;
        }
        const saved = this.filters().centerId;
        if (centers.some((center) => center.id === saved)) {
          this.readNames(saved);
          this.reload();
        } else {
          // The saved doctors belong to a center that is gone.
          this.setCenter(centers[0].id);
        }
      },
      error: () => this.centersFailed.set(true),
    });
  }

  protected setCenter(centerId: string): void {
    this.readNames(centerId);
    this.change({ centerId, doctorIds: null });
  }

  /** Every doctor ticked is no filter; none ticked shows nothing. */
  protected setDoctors(ids: readonly string[]): void {
    this.change({ doctorIds: ids.length === this.doctors().length ? null : ids });
  }

  /** The last status stays ticked: without one the server would answer as for the default. */
  protected toggleStatus(status: AppointmentDetailsStatus, event: Event): void {
    const box = event.target as HTMLInputElement;
    const ticked = this.filters().statuses;
    const next = LIST_STATUSES.filter((item) =>
      item === status ? box.checked : ticked.includes(item),
    );
    if (next.length === 0) {
      box.checked = true;
      return;
    }
    this.change({ statuses: next });
  }

  /** Any change of a filter starts at the first page again. */
  protected change(patch: Partial<AppointmentFilters>): void {
    this.filters.update((filters) => ({ ...filters, ...patch }));
    this.storage.write(this.userId(), this.filters());
    this.page.set(0);
    this.reads.next(0);
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.reads.next(0);
  }

  protected resize(size: number): void {
    this.size.set(size);
    this.page.set(0);
    this.reads.next(0);
  }

  /** The same filters and page again: Retry, and after a change in the details dialog. */
  protected reload(): void {
    this.reads.next(0);
  }

  /** Opens the details of the schedule page; they say by themselves what the user may do. */
  protected open(id: string): void {
    if (this.opened) {
      return;
    }
    this.opened = true;
    openAppointmentDetails(this.dialogs, this.injector, {
      id,
      centers: this.centers() ?? [],
      doctors: this.doctors(),
      specialties: this.specialties(),
      noMove: true,
      // Marked as arrived, or changed by someone else: the dialog stays open over the new list.
      changed: () => this.reload(),
    }).closed.subscribe((result) => {
      this.opened = false;
      if (result) {
        // Cancelled or gone: the row may leave the list, so the focus waits for the reading.
        this.focusAfterRead = id;
        this.reload();
      } else {
        this.focus(id);
      }
    });
  }

  /** The body of the request, or why there is none: dates that cannot be asked for, or no doctor. */
  private query(): AppointmentListQuery | 'nothing' | null {
    const { centerId, from, to, doctorIds, statuses, needsRebooking } = this.filters();
    if (!centerId || this.problem()) {
      return null;
    }
    const chosen = this.choosesDoctors() ? doctorIds : null;
    if (chosen?.length === 0) {
      return 'nothing';
    }
    const patient = appointmentSearch(this.patient.value);
    return {
      centerId,
      from,
      to,
      doctorIds: [...(chosen ?? [])],
      statuses: [...statuses],
      ...(needsRebooking ? { needsRebooking: true } : {}),
      ...(patient ? { patient } : {}),
      page: this.page(),
      size: this.size(),
    };
  }

  private read(pause: number): Observable<ListState | null> {
    const query = this.query();
    if (!query) {
      return of(null);
    }
    if (query === 'nothing') {
      const page = { items: [], page: 0, size: this.size(), totalElements: 0, totalPages: 0 };
      return of<ListState>({ kind: 'done', page });
    }
    return timer(pause).pipe(
      switchMap(() => this.api.listAppointments(query)),
      map((page): ListState => ({ kind: 'done', page })),
      catchError(() => of<ListState>({ kind: 'failed' })),
      startWith<ListState>({ kind: 'loading' }),
    );
  }

  private show(state: ListState | null): void {
    this.loading.set(state?.kind === 'loading');
    if (!state || state.kind === 'loading') {
      return;
    }
    if (state.kind === 'failed') {
      this.failed.set(true);
      this.result.set(null);
      return;
    }
    const { page } = state;
    if (page.items.length === 0 && page.totalPages > 0 && this.page() >= page.totalPages) {
      // The last page emptied, e.g. after a cancel: the page that is the last one now.
      this.goTo(page.totalPages - 1);
      return;
    }
    this.failed.set(false);
    this.result.set(page);
    const id = this.focusAfterRead;
    if (id) {
      this.focusAfterRead = null;
      // After the rows of the new reading are drawn.
      setTimeout(() => this.focus(id));
    }
  }

  /**
   * The doctors and specialties of a center come with its schedule, read for today only and as a
   * background reading: nobody opened the schedule. Without them the list shows no doctor names
   * and offers no doctor filter.
   */
  private readNames(centerId: string): void {
    this.names?.unsubscribe();
    this.doctors.set([]);
    this.specialties.set([]);
    const today: LocalDate = this.today();
    this.names = this.api
      .schedule(centerId, today, today, { refresh: true })
      .pipe(catchError(() => of(null)))
      .subscribe((schedule) => {
        this.doctors.set(schedule?.doctors ?? []);
        this.specialties.set(schedule?.specialties ?? []);
      });
  }

  /** Back to the row or card that was pressed; when it is gone, to the list. */
  private focus(id: string): void {
    const root = this.host.nativeElement;
    const controls = [...root.querySelectorAll<HTMLElement>(`[${ID_ATTRIBUTE}]`)].filter(
      (item) => item.getAttribute(ID_ATTRIBUTE) === id,
    );
    // The table or the cards: whichever is on the screen.
    const control = controls.find((item) => item.offsetParent !== null) ?? controls[0];
    (control ?? root.querySelector<HTMLElement>('[data-testid="appointments-results"]'))?.focus({
      preventScroll: true,
    });
  }

  private named(item?: { nameAr: string; nameEn: string }): string {
    return item ? localName(item, this.language.language()) || item.nameAr || item.nameEn : '';
  }
}
