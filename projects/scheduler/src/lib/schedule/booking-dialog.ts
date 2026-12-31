import { DIALOG_DATA, DialogConfig, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgCheckChip,
  ClgDialog,
  ClgDialogService,
  ClgEmptyState,
  ClgInput,
  ClgPhoneInput,
  ClgProgressBar,
  ClgSelect,
  ClgSelectOption,
  FormErrorsService,
  WriteErrors,
  egyptianMobileValidator,
  localName,
  nameSearchKey,
  toNationalPhone,
} from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Subject, catchError, map, merge, of, startWith, switchMap, timer } from 'rxjs';

import { dateLabel } from '../configuration/closed-dates';
import {
  SCHEDULER_CLOCK,
  busyPeriodsOf,
  endOfSlots,
  freeSlotsFrom,
  lengthLimit,
} from '../data/appointment-slots';
import { LookupPatient, NewProvisionalPatient, PatientLookup } from '../data/patient-lookup';
import { cairoToday } from '../data/schedule-time';
import { SchedulerApi } from '../data/scheduler-api';
import { SchedulerCenter } from '../data/scheduler-centers';
import { APPOINTMENT_ERRORS, appointmentErrorOf } from '../data/scheduler-errors';
import {
  AppointmentDetails,
  AppointmentType,
  LocalDate,
  LocalTime,
  MAX_APPOINTMENT_SLOTS,
  Period,
  Schedule,
  ScheduleDoctor,
  ScheduleSpecialty,
} from '../data/scheduler.models';
import { appointmentSearch } from './appointment-search';
import { WalkInData, WalkInTime, walkInTime } from './walk-in';

/** The free slot a booking starts at, with what decides how long it may be. */
export interface BookingSlot {
  centerId: string;
  /** null when the center's names are not known. */
  center: SchedulerCenter | null;
  doctor: ScheduleDoctor;
  specialty: ScheduleSpecialty | null;
  date: LocalDate;
  start: LocalTime;
  /** The doctor's working periods and slot length that day. */
  periods: readonly Period[];
  slotMinutes: number;
  /** The doctor's booked times that day. */
  busy: readonly Period[];
}

/** What is kept of a booking whose time was taken: in memory only. */
export interface BookingDraft {
  patient: LookupPatient;
  typeId: string;
}

export interface BookingDialogData {
  /**
   * The chosen slot, shown read-only. null is for the "Add appointment" button, which opens this
   * dialog without one and adds the choice of doctor, date and time.
   */
  slot: BookingSlot | null;
  /** The patient and the type of a booking whose time was taken. */
  draft: BookingDraft | null;
  /**
   * A walk-in: no slot is given. The doctor is picked here and the time is today's next free one
   * of that doctor, never another.
   */
  walkIn?: WalkInData | null;
}

/** The new appointment, or what to keep while another time is picked. */
export type BookingResult = { booked: AppointmentDetails } | { slotTaken: BookingDraft };

type SearchState =
  { kind: 'idle' | 'loading' | 'failed' } | { kind: 'done'; results: readonly LookupPatient[] };

/** Typing pauses this long before a request. */
const PAUSE_MS = 300;

const LENGTHS = Array.from({ length: MAX_APPOINTMENT_SLOTS }, (_, i) => i + 1);

/** patient-service codes without a field, and the field they belong to. */
const PATIENT_CODE_FIELDS: Readonly<Record<string, string>> = {
  'patient.name-ar-invalid': 'nameAr',
  'patient.name-ar-too-short': 'nameAr',
  'patient.name-en-invalid': 'nameEn',
  'patient.mobile-invalid': 'mobile',
};

/**
 * Pass the opener's injector: the app provides SchedulerApi and PatientLookup on the route, which
 * a dialog does not see by itself.
 */
export function openBookingDialog(
  dialogs: ClgDialogService,
  injector: Injector,
  data: BookingDialogData,
) {
  return dialogs.open<BookingResult, BookingDialogData, BookingDialog>(BookingDialog, {
    ...BookingDialog.config,
    data,
    injector,
    // Not the close button, which comes first.
    autoFocus: data.draft ? 'button[type="submit"]' : 'input',
    maxHeight: 'calc(100dvh - 2rem)',
    panelClass: ['clg-dialog-panel', 'overflow-y-auto'],
  });
}

/**
 * Books one appointment: a patient found by name or mobile, or a new provisional one, a type and a
 * length in slots. What is typed and found lives in this component only, never in a URL, a log or
 * storage, and is gone when the dialog closes.
 */
@Component({
  selector: 'clg-booking-dialog',
  imports: [
    ClgAlert,
    ClgBadge,
    ClgButton,
    ClgCheckChip,
    ClgDialog,
    ClgEmptyState,
    ClgInput,
    ClgPhoneInput,
    ClgProgressBar,
    ClgSelect,
    ReactiveFormsModule,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog [titleKey]="'scheduler.schedule.' + (walkIn ? 'walkIn' : 'book') + '.title'">
      <form
        id="booking-form"
        class="flex flex-col gap-4"
        novalidate
        autocomplete="off"
        (submit)="$event.preventDefault(); save()"
      >
        @if (!walkIn && slot(); as slot) {
          <dl
            class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-md border border-ink-200 bg-ink-50 px-3 py-2"
            data-testid="book-slot-details"
          >
            <dt class="text-ink-600">{{ 'scheduler.schedule.book.doctor' | transloco }}</dt>
            <dd class="font-semibold text-ink-900" data-testid="book-doctor">
              {{ name(slot.doctor) }}
            </dd>
            @if (slot.specialty; as specialty) {
              <dt class="text-ink-600">{{ 'scheduler.schedule.book.specialty' | transloco }}</dt>
              <dd class="text-ink-900" data-testid="book-specialty">{{ name(specialty) }}</dd>
            }
            @if (slot.center; as center) {
              <dt class="text-ink-600">{{ 'scheduler.schedule.book.center' | transloco }}</dt>
              <dd class="text-ink-900" data-testid="book-center">{{ name(center) }}</dd>
            }
            <dt class="text-ink-600">{{ 'scheduler.schedule.book.date' | transloco }}</dt>
            <dd class="text-ink-900" data-testid="book-date">{{ date() }}</dd>
            <dt class="text-ink-600">{{ 'scheduler.schedule.book.start' | transloco }}</dt>
            <dd class="font-semibold text-ink-900 tabular-nums" data-testid="book-start">
              <bdi>{{ slot.start }}</bdi>
            </dd>
          </dl>
        }

        <fieldset class="flex min-w-0 flex-col gap-3" data-testid="book-patient">
          <legend class="mb-2 text-sm font-medium text-ink-700">
            {{ 'scheduler.schedule.book.patient.label' | transloco }}
          </legend>
          @if (patient(); as chosen) {
            <div
              class="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-ink-200 px-3 py-2"
              data-testid="book-chosen"
            >
              <span class="font-semibold text-ink-900" data-testid="book-chosen-name">{{
                name(chosen)
              }}</span>
              @if (chosen.status !== 'REGISTERED') {
                <clg-badge
                  data-testid="book-chosen-status"
                  [tone]="chosen.status === 'INACTIVE' ? 'neutral' : 'warning'"
                  >{{
                    'scheduler.schedule.book.patient.status.' + chosen.status | transloco
                  }}</clg-badge
                >
              }
              <span class="text-ink-600">{{
                'scheduler.schedule.find.mobile' | transloco: { digits: chosen.mobileLast3 }
              }}</span>
              <button
                clgButton
                class="ms-auto"
                type="button"
                data-testid="book-change-patient"
                [attr.aria-disabled]="saving() ? true : null"
                (click)="changePatient()"
              >
                {{ 'scheduler.schedule.book.patient.change' | transloco }}
              </button>
            </div>
          } @else if (adding()) {
            <p class="text-ink-600" data-testid="book-new-intro">
              {{ 'scheduler.schedule.book.patient.newIntro' | transloco }}
            </p>
            <clg-input
              labelKey="scheduler.schedule.book.patient.nameAr"
              field="nameAr"
              dir="rtl"
              lang="ar"
              data-testid="book-name-ar"
              [formControl]="nameAr"
              [error]="
                nameMissing() ? ('scheduler.schedule.book.patient.nameRequired' | transloco) : null
              "
            />
            <clg-input
              labelKey="scheduler.schedule.book.patient.nameEn"
              field="nameEn"
              dir="ltr"
              lang="en"
              data-testid="book-name-en"
              [formControl]="nameEn"
            />
            <clg-phone-input
              labelKey="scheduler.schedule.book.patient.mobile"
              field="mobile"
              data-testid="book-mobile"
              [control]="mobile"
            />
            <div>
              <button
                clgButton
                type="button"
                data-testid="book-back-to-search"
                [attr.aria-disabled]="saving() ? true : null"
                (click)="searchAgain()"
              >
                {{ 'scheduler.schedule.book.patient.backToSearch' | transloco }}
              </button>
            </div>
          } @else {
            <div class="flex flex-col gap-3" role="search">
              <clg-input
                dir="auto"
                labelKey="scheduler.schedule.book.patient.search"
                hintKey="scheduler.schedule.book.patient.hint"
                data-testid="book-query"
                [formControl]="query"
                [error]="
                  patientMissing() ? ('scheduler.schedule.book.patient.required' | transloco) : null
                "
              />
              <!-- Always on the page: a live region is only read when its text changes. -->
              <p class="sr-only" role="status" data-testid="book-search-status">
                @switch (search().kind) {
                  @case ('loading') {
                    {{ 'scheduler.schedule.find.loading' | transloco }}
                  }
                  @case ('done') {
                    {{
                      'scheduler.schedule.book.patient.count'
                        | transloco: { count: results().length }
                    }}
                  }
                }
              </p>
              @switch (search().kind) {
                @case ('loading') {
                  <clg-progress-bar data-testid="book-search-loading" />
                }
                @case ('failed') {
                  <clg-alert data-testid="book-search-error">
                    {{ 'scheduler.schedule.find.failed' | transloco }}
                  </clg-alert>
                  <div>
                    <button
                      clgButton
                      type="button"
                      data-testid="book-search-retry"
                      (click)="retry.next()"
                    >
                      {{ 'scheduler.configuration.retry' | transloco }}
                    </button>
                  </div>
                }
                @case ('done') {
                  @if (results().length === 0) {
                    <clg-empty-state
                      data-testid="book-search-empty"
                      titleKey="scheduler.schedule.book.patient.empty.title"
                      messageKey="scheduler.schedule.book.patient.empty.message"
                    />
                  } @else {
                    <ul
                      class="flex max-h-48 flex-col divide-y divide-ink-200 overflow-y-auto rounded-md border border-ink-200"
                    >
                      @for (item of results(); track item.id) {
                        @let inactive = item.status === 'INACTIVE';
                        <li>
                          <button
                            type="button"
                            class="flex w-full flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-start text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700"
                            data-testid="book-result"
                            [class]="
                              inactive
                                ? 'cursor-not-allowed bg-ink-50 text-ink-600'
                                : 'text-ink-700 hover:bg-ink-50'
                            "
                            [attr.aria-disabled]="inactive ? true : null"
                            (click)="choose(item)"
                          >
                            <span
                              class="font-semibold"
                              [class.text-ink-900]="!inactive"
                              data-testid="book-result-name"
                              >{{ name(item) }}</span
                            >
                            @if (item.status !== 'REGISTERED') {
                              <clg-badge
                                data-testid="book-result-status"
                                [tone]="inactive ? 'neutral' : 'warning'"
                                >{{
                                  'scheduler.schedule.book.patient.status.' + item.status
                                    | transloco
                                }}</clg-badge
                              >
                            }
                            <span class="text-ink-600" data-testid="book-result-mobile">{{
                              'scheduler.schedule.find.mobile'
                                | transloco: { digits: item.mobileLast3 }
                            }}</span>
                            @if (inactive) {
                              <span class="basis-full text-xs" data-testid="book-result-inactive">{{
                                'scheduler.schedule.book.patient.inactive' | transloco
                              }}</span>
                            }
                          </button>
                        </li>
                      }
                    </ul>
                  }
                }
              }
              <div>
                <button clgButton type="button" data-testid="book-new-patient" (click)="addNew()">
                  {{ 'scheduler.schedule.book.patient.newProvisional' | transloco }}
                </button>
              </div>
            </div>
          }
        </fieldset>

        @if (walkIn) {
          @if (today()) {
            @if (specialtyOptions().length === 0) {
              <clg-alert tone="warning" data-testid="walkin-no-doctors">
                {{ 'scheduler.schedule.walkIn.noDoctors' | transloco }}
              </clg-alert>
            } @else {
              <clg-select
                labelKey="scheduler.schedule.walkIn.specialty"
                placeholderKey="scheduler.schedule.walkIn.allSpecialties"
                data-testid="walkin-specialty"
                [options]="specialtyOptions()"
                [formControl]="specialtyId"
              />
              <!-- Each doctor is listed with today's next free time, or why there is none. -->
              <clg-select
                labelKey="scheduler.schedule.walkIn.doctor"
                placeholderKey="common.choose"
                data-testid="walkin-doctor"
                [options]="doctorOptions()"
                [formControl]="doctorId"
                [error]="
                  doctorMissing() ? ('scheduler.schedule.walkIn.doctorRequired' | transloco) : null
                "
              />
            }
          } @else if (todayFailed()) {
            <clg-alert data-testid="walkin-today-error">
              {{ 'scheduler.schedule.walkIn.failed' | transloco }}
            </clg-alert>
            <div>
              <button
                clgButton
                type="button"
                data-testid="walkin-today-retry"
                (click)="loadToday()"
              >
                {{ 'scheduler.configuration.retry' | transloco }}
              </button>
            </div>
          } @else {
            <clg-progress-bar data-testid="walkin-today-loading" />
          }
        }

        @if (types(); as list) {
          @if (list.length === 0) {
            <clg-alert tone="warning" data-testid="book-no-types">
              {{ 'scheduler.schedule.book.type.none' | transloco }}
            </clg-alert>
          } @else {
            <clg-select
              labelKey="scheduler.schedule.book.type.label"
              placeholderKey="common.choose"
              data-testid="book-type"
              [options]="typeOptions()"
              [formControl]="typeId"
              [error]="typeMissing() ? ('scheduler.schedule.book.type.required' | transloco) : null"
            />
          }
        } @else if (typesFailed()) {
          <clg-alert data-testid="book-types-error">
            {{ 'scheduler.schedule.book.type.failed' | transloco }}
          </clg-alert>
          <div>
            <button clgButton type="button" data-testid="book-types-retry" (click)="loadTypes()">
              {{ 'scheduler.configuration.retry' | transloco }}
            </button>
          </div>
        } @else {
          <clg-progress-bar data-testid="book-types-loading" />
        }

        <div
          class="flex flex-col gap-2"
          role="radiogroup"
          data-testid="book-length"
          aria-labelledby="booking-length-label"
          [attr.aria-describedby]="limit() ? 'booking-length-limit' : null"
        >
          <span class="text-sm font-medium text-ink-700" id="booking-length-label">
            {{ 'scheduler.schedule.book.length.label' | transloco }}
          </span>
          <div class="flex">
            @for (count of lengths; track count) {
              <label
                clgCheckChip
                joined
                class="min-w-12 has-disabled:cursor-not-allowed has-disabled:bg-ink-100 has-disabled:text-ink-600 has-disabled:line-through"
              >
                <input
                  type="radio"
                  name="booking-length"
                  [value]="count"
                  [checked]="slots() === count"
                  [disabled]="count > free()"
                  [attr.aria-describedby]="count > free() ? 'booking-length-limit' : null"
                  (change)="chooseLength(count)"
                />
                <span>{{ count }}</span>
              </label>
            }
          </div>
          @if (limit(); as reason) {
            <p class="text-sm text-ink-600" id="booking-length-limit" data-testid="book-limit">
              {{ 'scheduler.schedule.book.length.limit.' + reason | transloco }}
            </p>
          }
          @if (shortFor(); as type) {
            <p class="text-sm text-gold-800" role="status" data-testid="book-type-short">
              {{
                'scheduler.schedule.book.type.short'
                  | transloco: { slots: type.slots, free: free() }
              }}
            </p>
          }
        </div>

        @if (walkIn) {
          <!-- Always on the page: a live region is only read when its text changes. -->
          <p class="flex flex-wrap gap-x-2" role="status" data-testid="walkin-time">
            @if (walkInTime(); as time) {
              @if (time.start) {
                <span class="text-ink-600">{{ 'scheduler.schedule.walkIn.next' | transloco }}</span>
                <span class="font-semibold text-ink-900 tabular-nums"
                  ><bdi>{{ time.start }}</bdi></span
                >
              } @else {
                <span class="font-semibold text-ink-900" data-testid="walkin-reason">{{
                  'scheduler.schedule.walkIn.reason.' + time.reason | transloco
                }}</span>
              }
            }
          </p>
          @if (moved()) {
            <clg-alert data-testid="walkin-moved">
              @if (slot(); as slot) {
                {{ 'scheduler.schedule.walkIn.moved' | transloco: { time: slot.start } }}
              } @else {
                {{ 'scheduler.schedule.walkIn.gone' | transloco }}
              }
            </clg-alert>
          }
        }

        @if (end(); as end) {
          <p class="flex flex-wrap gap-x-2" data-testid="book-end">
            <span class="text-ink-600">{{ 'scheduler.schedule.book.end' | transloco }}</span>
            <span class="font-semibold text-ink-900 tabular-nums"
              ><bdi>{{ end.time }}</bdi></span
            >
            <span class="text-ink-600">{{
              'scheduler.schedule.book.length.minutes' | transloco: { minutes: end.minutes }
            }}</span>
          </p>
        }

        @if (problem(); as key) {
          <clg-alert data-testid="book-problem">{{ key | transloco }}</clg-alert>
        }
        @if (saving()) {
          <clg-progress-bar data-testid="book-saving" />
        }
      </form>
      <ng-container clgDialogActions>
        <button
          clgButton
          type="button"
          data-testid="book-cancel"
          [attr.aria-disabled]="saving() ? true : null"
          (click)="ref.close()"
        >
          {{ 'common.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          type="submit"
          form="booking-form"
          variant="primary"
          data-testid="book-save"
          [attr.aria-disabled]="saving() || noTime() ? true : null"
        >
          {{ 'scheduler.schedule.' + (walkIn ? 'walkIn' : 'book') + '.save' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class BookingDialog {
  /** Nothing closes the dialog while the booking is on its way. */
  static readonly config: DialogConfig<BookingDialogData, DialogRef<BookingResult, BookingDialog>> =
    {
      closePredicate: (_result, _config, dialog) =>
        !(dialog instanceof BookingDialog) || dialog.mayClose(),
    };

  protected readonly ref = inject<DialogRef<BookingResult, BookingDialog>>(DialogRef);
  private readonly data = inject<BookingDialogData>(DIALOG_DATA);
  private readonly api = inject(SchedulerApi);
  private readonly patients = inject(PatientLookup);
  private readonly language = inject(LanguageService);
  private readonly writeErrors = inject(WriteErrors);
  private readonly formErrors = inject(FormErrorsService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly transloco = inject(TranslocoService);
  private readonly clock = inject(SCHEDULER_CLOCK);

  protected readonly walkIn = this.data.walkIn ?? null;
  protected readonly lengths = LENGTHS;
  protected readonly slots = signal(1);

  /** "Now" of a walk-in: read again whenever the time is worked out, never while it is shown. */
  private readonly now = signal(this.clock());
  /** Today's schedule of the walk-in's center; null until it is read. */
  protected readonly today = signal<Schedule | null>(this.walkIn?.schedule ?? null);
  protected readonly todayFailed = signal(false);
  protected readonly specialtyId = new FormControl('', { nonNullable: true });
  protected readonly doctorId = new FormControl('', { nonNullable: true });
  private readonly chosenSpecialtyId = signal('');
  private readonly chosenDoctorId = signal('');
  /** The doctors a walk-in may go to, each with today's next free time for the chosen length. */
  private readonly doctors = computed(() => {
    const today = this.today();
    const now = this.now();
    const date = cairoToday(now);
    const slots = this.slots();
    return (today?.doctors ?? [])
      .filter((doctor) => doctor.active)
      .map((doctor) => {
        const day = today?.days.find((item) => item.doctorId === doctor.id && item.date === date);
        return { doctor, day, time: walkInTime(day, now, slots) };
      });
  });
  protected readonly specialtyOptions = computed<ClgSelectOption[]>(() =>
    (this.today()?.specialties ?? [])
      .filter(({ id }) => this.doctors().some(({ doctor }) => doctor.specialtyId === id))
      .map((specialty) => ({ value: specialty.id, label: this.name(specialty) })),
  );
  protected readonly doctorOptions = computed<ClgSelectOption[]>(() => {
    const specialtyId = this.chosenSpecialtyId();
    // Read here, so the texts follow the language.
    this.language.language();
    return this.doctors()
      .filter(({ doctor }) => !specialtyId || doctor.specialtyId === specialtyId)
      .map(({ doctor, time }) => ({
        value: doctor.id,
        label: this.transloco.translate('scheduler.schedule.walkIn.option', {
          doctor: this.name(doctor),
          time:
            time.start ??
            this.transloco.translate(`scheduler.schedule.walkIn.reason.${time.reason}`),
        }),
      }));
  });
  private readonly walkInDoctor = computed(
    () => this.doctors().find(({ doctor }) => doctor.id === this.chosenDoctorId()) ?? null,
  );
  /** The chosen doctor's next free time today, or why there is none; null while none is chosen. */
  protected readonly walkInTime = computed<WalkInTime | null>(
    () => this.walkInDoctor()?.time ?? null,
  );
  /** A walk-in's time was taken or has passed: the new one waits to be confirmed. */
  protected readonly moved = signal(false);

  /** The chosen slot, or for a walk-in the next free one of the chosen doctor. */
  protected readonly slot = computed<BookingSlot | null>(() => {
    const walkIn = this.walkIn;
    if (!walkIn) {
      return this.data.slot;
    }
    const chosen = this.walkInDoctor();
    const today = this.today();
    if (!chosen?.day || !chosen.time.start || !today) {
      return null;
    }
    const { doctor, day } = chosen;
    return {
      centerId: walkIn.centerId,
      center: null,
      doctor,
      specialty: today.specialties.find(({ id }) => id === doctor.specialtyId) ?? null,
      date: day.date,
      start: chosen.time.start,
      periods: day.periods,
      slotMinutes: day.slotMinutes,
      busy: busyPeriodsOf(day),
    };
  });
  /**
   * How many slots in a row are free from the start; every length while no slot is chosen, and for
   * a walk-in, whose start follows the length.
   */
  protected readonly free = computed(() => {
    const slot = this.slot();
    return slot && !this.walkIn
      ? freeSlotsFrom(slot.start, slot, slot.busy)
      : MAX_APPOINTMENT_SLOTS;
  });
  /** A walk-in whose doctor has no free time today, or whose day is not read: nothing to save. */
  protected readonly noTime = computed(
    () => !!this.walkIn && (!this.today() || (!!this.chosenDoctorId() && !this.slot())),
  );

  protected readonly patient = signal<LookupPatient | null>(this.data.draft?.patient ?? null);
  /** The fields of a new provisional patient are shown instead of the search. */
  protected readonly adding = signal(false);
  protected readonly query = new FormControl('', { nonNullable: true });
  protected readonly retry = new Subject<void>();
  protected readonly search = signal<SearchState>({ kind: 'idle' });
  protected readonly results = computed(() => {
    const state = this.search();
    return state.kind === 'done' ? state.results : [];
  });

  protected readonly nameAr = new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(150),
  });
  protected readonly nameEn = new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(150),
  });
  protected readonly mobile = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, egyptianMobileValidator],
  });

  /** The types that are offered; null until they are read. */
  protected readonly types = signal<readonly AppointmentType[] | null>(null);
  protected readonly typesFailed = signal(false);
  protected readonly typeId = new FormControl(this.data.draft?.typeId ?? '', { nonNullable: true });
  private readonly chosenTypeId = signal(this.typeId.value);
  protected readonly typeOptions = computed<ClgSelectOption[]>(() =>
    (this.types() ?? []).map((type) => ({ value: type.id, label: this.name(type) })),
  );
  private readonly type = computed(
    () => this.types()?.find((type) => type.id === this.chosenTypeId()) ?? null,
  );
  /** The chosen type, when it usually takes more slots than fit here. */
  protected readonly shortFor = computed(() => {
    const type = this.type();
    return type && type.slots > this.free() ? type : null;
  });

  /** Why the appointment cannot be longer; null when every length fits. */
  protected readonly limit = computed(() => {
    const slot = this.slot();
    return slot && this.free() < MAX_APPOINTMENT_SLOTS
      ? lengthLimit(slot.start, slot, slot.busy)
      : null;
  });
  protected readonly end = computed(() => {
    const slot = this.slot();
    const slots = this.slots();
    return slot && slots <= this.free()
      ? {
          time: endOfSlots(slot.start, slots, slot.slotMinutes),
          minutes: slots * slot.slotMinutes,
        }
      : null;
  });
  protected readonly date = computed(() => {
    const slot = this.slot();
    return slot ? dateLabel(slot.date, this.language.language()) : '';
  });

  protected readonly saving = signal(false);
  /** Translation key of why the server refused the booking. */
  protected readonly problem = signal<string | null>(null);
  /** Save was pressed: what is missing is said from then on. */
  private readonly submitted = signal(false);
  /** Closing was decided here, whatever is on its way. */
  private leaving = false;

  constructor() {
    this.formErrors.clear();
    this.destroyRef.onDestroy(() => this.formErrors.clear());
    merge(this.query.valueChanges.pipe(map(() => PAUSE_MS)), this.retry.pipe(map(() => 0)))
      .pipe(
        // Every change cancels the request before it and takes its results away: the last wins.
        switchMap((pause) => this.find(pause)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.search.set(state));
    this.typeId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      this.chosenTypeId.set(id);
      this.lengthOfType();
      this.recalculate();
    });
    this.specialtyId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      this.chosenSpecialtyId.set(id);
      // A doctor of another specialty is no longer in the list.
      if (!this.doctorOptions().some(({ value }) => value === this.doctorId.value)) {
        this.doctorId.setValue('');
      }
    });
    this.doctorId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      this.chosenDoctorId.set(id);
      this.recalculate();
    });
    this.loadTypes();
    if (this.walkIn && !this.today()) {
      this.loadToday();
    }
  }

  /** False while the booking is being saved. */
  mayClose(): boolean {
    return this.leaving || !this.saving();
  }

  protected name(item: { nameAr: string; nameEn: string }): string {
    // A provisional patient may have one name only.
    return localName(item, this.language.language()) || item.nameAr || item.nameEn;
  }

  protected patientMissing(): boolean {
    return this.submitted() && !this.patient();
  }

  protected nameMissing(): boolean {
    return this.submitted() && !clean(this.nameAr.value) && !clean(this.nameEn.value);
  }

  protected typeMissing(): boolean {
    return this.submitted() && !this.type();
  }

  protected doctorMissing(): boolean {
    return this.submitted() && !this.chosenDoctorId();
  }

  protected chooseLength(count: number): void {
    this.slots.set(count);
    this.recalculate();
  }

  /** Reads today's schedule of the walk-in's center. */
  protected loadToday(): void {
    const walkIn = this.walkIn;
    if (!walkIn) {
      return;
    }
    this.todayFailed.set(false);
    const date = cairoToday(this.clock());
    this.api
      .schedule(walkIn.centerId, date, date)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (schedule) => {
          this.today.set(schedule);
          this.now.set(this.clock());
          this.saving.set(false);
          if (this.moved()) {
            this.focus('[data-testid="book-save"]');
          }
        },
        error: () => {
          this.today.set(null);
          this.todayFailed.set(true);
          this.saving.set(false);
        },
      });
  }

  /** The doctor, the type or the length of a walk-in changed: its time is worked out from now. */
  private recalculate(): void {
    if (this.walkIn) {
      this.now.set(this.clock());
      this.moved.set(false);
    }
  }

  protected loadTypes(): void {
    this.typesFailed.set(false);
    this.api
      .appointmentTypes()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (types) => {
          const offered = types.filter((type) => type.active);
          this.types.set(offered);
          if (!offered.some((type) => type.id === this.typeId.value)) {
            this.typeId.setValue('');
          }
          this.lengthOfType();
        },
        error: () => this.typesFailed.set(true),
      });
  }

  protected choose(patient: LookupPatient): void {
    if (patient.status === 'INACTIVE') {
      return;
    }
    this.patient.set(patient);
    this.problem.set(null);
    this.query.setValue('');
    this.focus('[data-testid="book-type"] select', '[data-testid="book-change-patient"]');
  }

  protected changePatient(): void {
    if (this.saving()) {
      return;
    }
    this.patient.set(null);
    this.adding.set(false);
    this.problem.set(null);
    this.focus('[data-testid="book-query"] input');
  }

  /** What was searched for starts the new patient. */
  protected addNew(): void {
    const typed = this.query.value;
    const mobile = toNationalPhone(typed);
    const name = /^\+?\d+$/.test(mobile) ? null : nameSearchKey(typed);
    this.nameAr.reset(name && 'nameAr' in name ? name.nameAr : '');
    this.nameEn.reset(name && 'nameEn' in name ? name.nameEn : '');
    this.mobile.reset(name ? '' : mobile);
    this.formErrors.clear();
    this.submitted.set(false);
    this.adding.set(true);
    this.focus('[data-testid="book-patient"] input');
  }

  protected searchAgain(): void {
    if (this.saving()) {
      return;
    }
    this.adding.set(false);
    this.formErrors.clear();
    this.focus('[data-testid="book-query"] input');
  }

  protected save(): void {
    if (this.saving() || this.noTime() || (!this.walkIn && !this.slot())) {
      return;
    }
    // What the user sees now is what may be saved.
    const shown = this.slot()?.start;
    this.problem.set(null);
    this.formErrors.clear();
    this.submitted.set(true);
    const patient = this.patient();
    const adding = !patient && this.adding();
    if (adding) {
      this.mobile.markAsTouched();
      this.nameAr.markAsTouched();
      this.nameEn.markAsTouched();
    }
    if (
      adding
        ? this.nameMissing() || this.nameAr.invalid || this.nameEn.invalid || this.mobile.invalid
        : !patient
    ) {
      this.focus('[data-testid="book-patient"] input[aria-invalid="true"]');
      return;
    }
    if (this.walkIn && !this.chosenDoctorId()) {
      this.focus('[data-testid="walkin-doctor"] select');
      return;
    }
    const type = this.type();
    if (!type || this.slots() > this.free()) {
      this.focus('[data-testid="book-type"] select');
      return;
    }
    if (this.walkIn) {
      // The time may have passed while the dialog was open.
      this.now.set(this.clock());
    }
    const slot = this.slot();
    if (!slot || slot.start !== shown) {
      // Never another time without the user seeing it first: it is shown, and saved when confirmed.
      this.moved.set(true);
      this.focus('[data-testid="book-save"]', '[data-testid="walkin-doctor"] select');
      return;
    }
    this.moved.set(false);
    this.saving.set(true);
    if (patient) {
      this.book(slot, patient, type.id);
      return;
    }
    const added: NewProvisionalPatient = {
      mobile: toNationalPhone(this.mobile.value),
      centerId: slot.centerId,
    };
    const nameAr = clean(this.nameAr.value);
    const nameEn = clean(this.nameEn.value);
    if (nameAr) {
      added.nameAr = nameAr;
    }
    if (nameEn) {
      added.nameEn = nameEn;
    }
    this.patients
      .createProvisional(added)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          // From here on the patient exists: a booking that fails is tried again with the same ID.
          this.patient.set(created);
          this.adding.set(false);
          this.book(slot, created, type.id);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          if (this.writeErrors.handle(error, { codeFields: PATIENT_CODE_FIELDS }).onField) {
            this.problem.set('scheduler.schedule.book.patient.rejected');
            this.focus('[data-testid="book-patient"] input[aria-invalid="true"]');
          }
        },
      });
  }

  private book(slot: BookingSlot, patient: LookupPatient, typeId: string): void {
    this.api
      .bookAppointment({
        centerId: slot.centerId,
        doctorId: slot.doctor.id,
        date: slot.date,
        start: slot.start,
        typeId,
        slots: this.slots(),
        patientId: patient.id,
        walkIn: this.walkIn !== null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (booked) => this.close({ booked }),
        error: (error: unknown) => {
          if (this.walkIn && appointmentErrorOf(error) === APPOINTMENT_ERRORS.slotTaken) {
            // Today is read again; the new time is shown and has to be confirmed.
            this.moved.set(true);
            this.loadToday();
            return;
          }
          this.saving.set(false);
          switch (appointmentErrorOf(error)) {
            case APPOINTMENT_ERRORS.slotTaken:
              // Another time is picked on the schedule; the patient and the type wait for it.
              this.close({ slotTaken: { patient, typeId } });
              break;
            case APPOINTMENT_ERRORS.patientOverlap:
            case APPOINTMENT_ERRORS.notBookable:
            case APPOINTMENT_ERRORS.patientInactive:
              this.problem.set(`errors.${appointmentErrorOf(error)}`);
              this.focus('[data-testid="book-save"]');
              break;
            default:
              this.writeErrors.handle(error);
          }
        },
      });
  }

  private close(result: BookingResult): void {
    this.leaving = true;
    this.ref.close(result);
  }

  /** The type's usual length, or the longest that fits here. */
  private lengthOfType(): void {
    const type = this.type();
    if (type) {
      this.slots.set(Math.max(1, Math.min(type.slots, this.free())));
    }
  }

  private find(pause: number) {
    const key = appointmentSearch(this.query.value);
    if (!key) {
      return of<SearchState>({ kind: 'idle' });
    }
    return timer(pause).pipe(
      switchMap(() => this.patients.search(key)),
      map((results): SearchState => ({ kind: 'done', results })),
      catchError(() => of<SearchState>({ kind: 'failed' })),
      startWith<SearchState>({ kind: 'loading' }),
    );
  }

  /** Focuses the first of the elements that is there, once the current change is on the page. */
  private focus(...selectors: string[]): void {
    afterNextRender(
      () => {
        for (const selector of selectors) {
          const element = this.host.nativeElement.querySelector<HTMLElement>(selector);
          if (element) {
            element.focus();
            return;
          }
        }
      },
      { injector: this.injector },
    );
  }
}

function clean(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}
