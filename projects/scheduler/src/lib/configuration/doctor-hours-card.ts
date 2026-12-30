import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgButton,
  ClgConfirmService,
  ClgEmptyState,
  ClgProgressBar,
  ClgSectionCard,
  ClgSelect,
  FormErrorsService,
  ToastService,
  WriteErrors,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, Subscription, catchError, forkJoin, map, of, throwError } from 'rxjs';

import { addDays } from '../data/schedule-time';
import { SchedulerApi } from '../data/scheduler-api';
import { SchedulerCenter } from '../data/scheduler-centers';
import { CenterConfig, DoctorHours, ScheduleDoctor, WeekPeriods } from '../data/scheduler.models';
import { TODAY } from './closed-dates';
import { confirmLeave } from './confirm-leave';
import {
  DoctorDraft,
  checkDoctorDraft,
  doctorContentOf,
  toDoctorDraft,
  withinCenter,
} from './doctor-hours';
import { SaveBar, SaveProblem, saveProblemOf } from './save-bar';
import { SlotPicker } from './slot-picker';
import { WeekEditor } from './week-editor';
import { DayDraft, closedWeek, toDays, toWeek } from './week-hours';

/** Two weeks: a week full of closed dates does not say whose hours are set. */
const LOOK_AHEAD_DAYS = 13;

/** "Doctor working hours": slot length and weekly hours of one doctor at one center. */
@Component({
  selector: 'clg-doctor-hours-card',
  imports: [
    ClgAlert,
    ClgButton,
    ClgEmptyState,
    ClgProgressBar,
    ClgSectionCard,
    ClgSelect,
    ReactiveFormsModule,
    SaveBar,
    SlotPicker,
    TranslocoPipe,
    WeekEditor,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <clg-section-card titleKey="scheduler.configuration.doctor.title">
      @if (!center().days) {
        <clg-empty-state
          data-testid="center-first"
          titleKey="scheduler.configuration.doctor.centerFirst.title"
          messageKey="scheduler.configuration.doctor.centerFirst.message"
        />
      } @else {
        @if (doctors(); as list) {
          @if (list.length === 0) {
            <clg-empty-state
              data-testid="no-doctors"
              titleKey="scheduler.configuration.doctor.noDoctors"
            />
          } @else {
            <clg-select
              class="block w-full sm:w-80"
              labelKey="scheduler.configuration.doctor.picker"
              data-testid="doctor-picker"
              [placeholderKey]="doctorId() ? undefined : 'common.choose'"
              [options]="options()"
              [formControl]="picker"
            />
          }
        }
        @if (loadFailed()) {
          <clg-alert data-testid="load-error">
            {{ 'scheduler.configuration.loadFailed' | transloco }}
          </clg-alert>
          <div>
            <button clgButton type="button" data-testid="retry" (click)="retry()">
              {{ 'scheduler.configuration.retry' | transloco }}
            </button>
          </div>
        } @else if (loading()) {
          <clg-progress-bar />
        }
        @if (draft(); as form) {
          <div class="flex flex-col gap-8" [attr.inert]="saving() ? '' : null">
            <clg-slot-picker
              labelKey="scheduler.configuration.doctor.slot"
              hintKey="scheduler.configuration.doctor.slotHint"
              [value]="form.slotMinutes"
              [defaultMinutes]="center().defaultSlotMinutes"
              [error]="slotMessage()"
              (picked)="setSlot($event)"
            />
            @if (form.days; as days) {
              <div class="flex flex-col gap-3">
                <clg-week-editor
                  textsKey="scheduler.configuration.doctor"
                  [days]="days"
                  [centerDays]="center().days"
                  [errors]="errors()"
                  (daysChange)="setDays($event)"
                />
                <div>
                  <button
                    clgButton
                    type="button"
                    data-testid="copy-center"
                    (click)="copyCenterHours()"
                  >
                    {{ 'scheduler.configuration.doctor.copyCenter' | transloco }}
                  </button>
                </div>
              </div>
            } @else {
              <clg-empty-state
                data-testid="doctor-hours-not-set"
                titleKey="scheduler.configuration.notSet.title"
                messageKey="scheduler.configuration.doctor.notSetMessage"
              >
                <div class="mt-2 flex flex-wrap justify-center gap-2">
                  <button
                    clgButton
                    type="button"
                    variant="accent"
                    data-testid="copy-center"
                    (click)="copyCenterHours()"
                  >
                    {{ 'scheduler.configuration.doctor.copyCenter' | transloco }}
                  </button>
                  <button clgButton type="button" data-testid="set-hours" (click)="setHours()">
                    {{ 'scheduler.configuration.notSet.action' | transloco }}
                  </button>
                </div>
              </clg-empty-state>
            }
          </div>
          <clg-save-bar
            saveKey="scheduler.configuration.doctor.save"
            [problem]="problem()"
            [dirty]="dirty()"
            [saving]="saving()"
            (save)="save()"
            (reload)="load()"
          />
        } @else if (doctors()?.length && !doctorId()) {
          <p class="text-sm text-ink-600" data-testid="choose-doctor">
            {{ 'scheduler.configuration.doctor.choose' | transloco }}
          </p>
        }
      }
    </clg-section-card>
  `,
})
export class DoctorHoursCard {
  private readonly api = inject(SchedulerApi);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toasts = inject(ToastService);
  private readonly writeErrors = inject(WriteErrors);
  private readonly formErrors = inject(FormErrorsService);
  private readonly confirm = inject(ClgConfirmService);
  private readonly today = inject(TODAY);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** As saved: a doctor's hours are checked against it, not against unsaved changes. */
  readonly center = input.required<CenterConfig>();
  /** Every center, to find the doctor's hours in the others. */
  readonly centers = input.required<readonly SchedulerCenter[]>();

  protected readonly picker = new FormControl('', { nonNullable: true });
  /** The active doctors of the center; null until they are read. */
  protected readonly doctors = signal<readonly ScheduleDoctor[] | null>(null);
  private readonly withoutHours = signal<ReadonlySet<string>>(new Set());
  protected readonly doctorId = signal('');

  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly saving = signal(false);
  protected readonly problem = signal<SaveProblem | null>(null);
  protected readonly draft = signal<DoctorDraft | null>(null);
  /** The hours as the server has them. */
  private readonly saved = signal<{ version: number; draft: DoctorDraft } | null>(null);
  private readonly others = signal<
    readonly { center: SchedulerCenter; days: WeekPeriods | null }[]
  >([]);

  /** Changes once the texts of a language are there, not already when it is chosen. */
  private readonly texts = toSignal(this.transloco.selectTranslation());
  protected readonly options = computed(() => {
    this.texts();
    const language = this.language.language();
    return (this.doctors() ?? []).map((doctor) => {
      const name = localName(doctor, language);
      return {
        value: doctor.id,
        label: this.withoutHours().has(doctor.id)
          ? this.transloco.translate('scheduler.configuration.doctor.withoutHours', { name })
          : name,
      };
    });
  });

  private readonly centerDays = computed(() => this.center().days ?? []);
  private readonly check = computed(() => {
    const draft = this.draft();
    const language = this.language.language();
    const others = this.others().map(({ center, days }) => ({
      centerName: localName(center, language),
      days,
    }));
    return draft && checkDoctorDraft(draft, this.centerDays(), others);
  });
  /** Messages show from the first Save on, then follow every change. */
  private readonly checked = signal(false);
  protected readonly errors = computed(() => (this.checked() ? this.check() : null));

  /** The form's own message, else the server's for this field. */
  protected readonly slotMessage = computed(() => {
    this.texts();
    const error = this.errors()?.slot;
    return error
      ? this.transloco.translate(error.key)
      : (this.formErrors.errors()['slotMinutes'] ?? null);
  });

  readonly dirty = computed(() => {
    const draft = this.draft();
    const saved = this.saved();
    const days = this.centerDays();
    return (
      draft !== null &&
      saved !== null &&
      doctorContentOf(draft, days) !== doctorContentOf(saved.draft, days)
    );
  });

  /** Empty while the center has no hours: there is nothing to load yet. */
  private readonly readyCenterId = computed(() =>
    this.center().days ? this.center().centerId : '',
  );
  /** The running load or save; a new one replaces it. */
  private request?: Subscription;

  constructor() {
    this.picker.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => this.choose(id));
    effect(() => {
      const ready = this.readyCenterId() !== '';
      untracked(() => {
        this.showDoctor('');
        this.doctors.set(null);
        if (ready) {
          this.loadDoctors();
        }
      });
    });
    this.destroyRef.onDestroy(() => {
      this.request?.unsubscribe();
      this.formErrors.clear();
    });
  }

  /** Reads the doctor's hours again; what was entered is dropped. */
  protected load(): void {
    const doctorId = this.doctorId();
    this.reset();
    this.loading.set(true);
    const centerId = this.center().centerId;
    const others = this.centers().filter((center) => center.id !== centerId);
    this.request = forkJoin({
      hours: this.api.doctorHours(doctorId, centerId),
      others: others.length
        ? forkJoin(
            others.map((center) =>
              this.daysAt(doctorId, center.id).pipe(map((days) => ({ center, days }))),
            ),
          )
        : of([]),
    }).subscribe({
      next: ({ hours, others }) => {
        this.loading.set(false);
        this.others.set(others);
        this.show(hours);
      },
      error: () => this.failed(),
    });
  }

  protected retry(): void {
    if (this.doctors()) {
      this.load();
    } else {
      this.loadDoctors();
    }
  }

  protected save(): void {
    const draft = this.draft();
    const saved = this.saved();
    if (!draft || !saved || this.saving()) {
      return;
    }
    this.problem.set(null);
    this.formErrors.clear();
    this.checked.set(true);
    if (draft.slotMinutes === null || this.check()?.any) {
      this.focus('[aria-invalid="true"]');
      return;
    }
    this.saving.set(true);
    this.request = this.api
      .saveDoctorHours({
        doctorId: this.doctorId(),
        centerId: this.center().centerId,
        slotMinutes: draft.slotMinutes === 'default' ? null : draft.slotMinutes,
        days: toDays(withinCenter(draft.days, this.centerDays())),
        version: saved.version,
      })
      .subscribe({
        next: (hours) => {
          this.saving.set(false);
          this.show(hours);
          this.toasts.success('scheduler.configuration.doctor.saved');
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.problem.set(saveProblemOf(error, this.writeErrors));
        },
      });
  }

  protected setSlot(slotMinutes: number | 'default'): void {
    this.formErrors.clear('slotMinutes');
    this.draft.update((draft) => draft && { ...draft, slotMinutes });
  }

  protected setHours(): void {
    this.setDays(closedWeek());
    this.focus('[data-testid="day-open"]');
  }

  protected copyCenterHours(): void {
    this.setDays(toWeek(this.centerDays()));
    // The pressed button of the empty state is gone.
    this.focus('[data-testid="copy-center"]');
    this.toasts.success('scheduler.configuration.doctor.copied');
  }

  protected setDays(days: DayDraft[]): void {
    this.draft.update((draft) => draft && { ...draft, days });
  }

  private loadDoctors(): void {
    this.reset();
    this.loading.set(true);
    const today = this.today();
    this.request = this.api
      .schedule(this.center().centerId, today, addDays(today, LOOK_AHEAD_DAYS))
      .subscribe({
        next: ({ doctors, days }) => {
          this.loading.set(false);
          this.withoutHours.set(
            new Set(days.filter((day) => day.state === 'HOURS_NOT_SET').map((day) => day.doctorId)),
          );
          this.doctors.set(doctors.filter((doctor) => doctor.active));
        },
        error: () => this.failed(),
      });
  }

  /** null when the doctor has no hours there, or does not work there at all. */
  private daysAt(doctorId: string, centerId: string): Observable<WeekPeriods | null> {
    return this.api.doctorHours(doctorId, centerId).pipe(
      map((hours) => hours.days),
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.status === 404
          ? of(null)
          : throwError(() => error),
      ),
    );
  }

  private choose(id: string): void {
    confirmLeave(this.confirm, this.dirty())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((leave) => {
        if (leave) {
          this.showDoctor(id);
        } else {
          this.picker.setValue(this.doctorId(), { emitEvent: false });
        }
      });
  }

  private showDoctor(id: string): void {
    this.doctorId.set(id);
    this.picker.setValue(id, { emitEvent: false });
    if (id) {
      this.load();
    } else {
      this.reset();
    }
  }

  private reset(): void {
    this.request?.unsubscribe();
    this.formErrors.clear();
    this.draft.set(null);
    this.saved.set(null);
    this.others.set([]);
    this.problem.set(null);
    this.saving.set(false);
    this.loading.set(false);
    this.loadFailed.set(false);
  }

  private failed(): void {
    this.loading.set(false);
    this.loadFailed.set(true);
  }

  private show(hours: DoctorHours): void {
    const draft = toDoctorDraft(hours);
    this.saved.set({ version: hours.version, draft });
    this.checked.set(false);
    this.draft.set(draft);
    this.withoutHours.update((ids) => {
      const next = new Set(ids);
      if (hours.days) {
        next.delete(hours.doctorId);
      } else {
        next.add(hours.doctorId);
      }
      return next;
    });
  }

  /** Focuses the first match, or the first field of a group, once the change is on the page. */
  private focus(selector: string): void {
    afterNextRender(
      () => {
        const match = this.host.nativeElement.querySelector<HTMLElement>(selector);
        const group = match?.getAttribute('role') === 'radiogroup';
        (group ? match?.querySelector('input') : match)?.focus();
      },
      { injector: this.injector },
    );
  }
}
