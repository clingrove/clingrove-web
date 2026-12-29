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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgButton,
  ClgEmptyState,
  ClgProgressBar,
  ClgSectionCard,
  ClgSelect,
  ClgSelectOption,
  ClgSwitch,
  FormErrorsService,
  ToastService,
  WriteErrors,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subscription } from 'rxjs';

import { SchedulerApi } from '../data/scheduler-api';
import { affectedCountOf } from '../data/scheduler-errors';
import { CenterConfig } from '../data/scheduler.models';
import {
  CenterDraft,
  DayDraft,
  MIDNIGHT,
  PeriodDraft,
  SLOT_MINUTES,
  checkDraft,
  closedWeek,
  contentOf,
  newPeriod,
  toDays,
  toDraft,
} from './center-settings';
import { TimeField } from './time-field';

/** Why the last save was refused; the form keeps what the user entered. */
type SaveProblem =
  { kind: 'stale' } | { kind: 'has-appointments'; count: number } | { kind: 'rejected' };

/** 2026-01-03 is a Saturday, the first day of the week. */
const SATURDAY = Date.UTC(2026, 0, 3);
const DAY_MS = 86_400_000;

/** "Center settings": default slot length, open days and hours of one center. */
@Component({
  selector: 'clg-center-settings-card',
  imports: [
    ClgAlert,
    ClgButton,
    ClgEmptyState,
    ClgProgressBar,
    ClgSectionCard,
    ClgSelect,
    ClgSwitch,
    ReactiveFormsModule,
    TimeField,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <clg-section-card titleKey="scheduler.configuration.center.title">
      @if (loading()) {
        <clg-progress-bar />
      } @else if (loadFailed()) {
        <clg-alert data-testid="load-error">
          {{ 'scheduler.configuration.loadFailed' | transloco }}
        </clg-alert>
        <div>
          <button clgButton type="button" data-testid="retry" (click)="load()">
            {{ 'scheduler.configuration.retry' | transloco }}
          </button>
        </div>
      }
      @if (draft(); as form) {
        @let shown = errors();
        <div class="flex flex-col gap-6" [attr.inert]="saving() ? '' : null">
          @let slotError = shown?.slot;
          <clg-select
            class="block sm:max-w-xs"
            labelKey="scheduler.configuration.center.slot"
            field="defaultSlotMinutes"
            data-testid="slot"
            [placeholderKey]="form.slotMinutes === null ? 'common.choose' : undefined"
            [options]="slotOptions"
            [formControl]="slot"
            [error]="slotError ? (slotError.key | transloco) : null"
          />

          @if (form.days; as days) {
            <div class="flex flex-col divide-y divide-ink-200 border-y border-ink-200">
              @for (day of days; track $index; let d = $index) {
                @let dayError = shown?.days?.[d];
                <div
                  class="grid gap-3 py-4 md:grid-cols-[14rem_1fr]"
                  role="group"
                  data-testid="day"
                  [attr.aria-labelledby]="dayId(d)"
                >
                  <div class="flex flex-col gap-1">
                    <label class="flex min-h-11 cursor-pointer items-center gap-3 md:min-h-9">
                      <input
                        type="checkbox"
                        clgSwitch
                        data-testid="day-open"
                        [checked]="day.open"
                        [attr.aria-labelledby]="dayId(d)"
                        [attr.aria-invalid]="dayError ? true : null"
                        [attr.aria-describedby]="dayError ? dayId(d) + '-error' : null"
                        (change)="toggle(d, $event)"
                      />
                      <span class="font-medium text-ink-900" [id]="dayId(d)">{{
                        dayNames()[d]
                      }}</span>
                      <span class="text-sm text-ink-600">
                        {{
                          (day.open
                            ? 'scheduler.configuration.center.open'
                            : 'scheduler.configuration.center.closed'
                          ) | transloco
                        }}
                      </span>
                    </label>
                    @if (dayError) {
                      <p
                        class="text-sm text-danger-700"
                        data-testid="day-error"
                        [id]="dayId(d) + '-error'"
                      >
                        {{ dayError.key | transloco }}
                      </p>
                    }
                  </div>

                  @if (day.open) {
                    <div class="flex min-w-0 flex-col gap-3">
                      @for (period of day.periods; track period.id; let p = $index) {
                        @let fromError = shown?.periods?.[period.id]?.from;
                        @let toError = shown?.periods?.[period.id]?.to;
                        <div
                          class="grid grid-cols-2 items-start gap-3 sm:grid-cols-[10rem_10rem_auto] sm:justify-start"
                          role="group"
                          data-testid="period"
                          [attr.data-period]="period.id"
                          [attr.aria-label]="
                            'scheduler.configuration.center.period'
                              | transloco: { day: dayNames()[d], n: p + 1 }
                          "
                        >
                          <clg-time-field
                            labelKey="scheduler.configuration.center.from"
                            data-testid="from"
                            [value]="period.from"
                            [error]="
                              fromError ? (fromError.key | transloco: fromError.params) : null
                            "
                            (valueChange)="setTime(d, period.id, { from: $event })"
                          />
                          <clg-time-field
                            labelKey="scheduler.configuration.center.to"
                            data-testid="to"
                            [value]="period.to"
                            [hintKey]="
                              period.to === midnight
                                ? 'scheduler.configuration.center.midnight'
                                : null
                            "
                            [error]="toError ? (toError.key | transloco: toError.params) : null"
                            (valueChange)="setTime(d, period.id, { to: $event })"
                          />
                          <button
                            clgButton
                            type="button"
                            variant="danger-ghost"
                            class="col-span-2 justify-self-start sm:col-span-1 sm:mt-6"
                            data-testid="remove-period"
                            [attr.aria-label]="
                              'scheduler.configuration.center.removePeriod'
                                | transloco: { day: dayNames()[d], n: p + 1 }
                            "
                            (click)="removePeriod(d, period.id)"
                          >
                            {{ 'scheduler.configuration.center.remove' | transloco }}
                          </button>
                        </div>
                      }
                      <div class="flex flex-wrap gap-2">
                        <button
                          clgButton
                          type="button"
                          data-testid="add-period"
                          [attr.aria-describedby]="dayId(d)"
                          (click)="addPeriod(d)"
                        >
                          {{ 'scheduler.configuration.center.addPeriod' | transloco }}
                        </button>
                        @if (day.periods.length > 0 && openDays() > 1) {
                          <button
                            clgButton
                            type="button"
                            variant="ghost"
                            data-testid="copy-day"
                            [attr.aria-describedby]="dayId(d)"
                            (click)="copyToOtherDays(d)"
                          >
                            {{ 'scheduler.configuration.center.copy' | transloco }}
                          </button>
                        }
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          } @else {
            <clg-empty-state
              data-testid="hours-not-set"
              titleKey="scheduler.configuration.notSet.title"
              messageKey="scheduler.configuration.notSet.message"
            >
              <button clgButton type="button" data-testid="set-hours" (click)="setHours()">
                {{ 'scheduler.configuration.notSet.action' | transloco }}
              </button>
            </clg-empty-state>
          }
        </div>

        @if (problem(); as refused) {
          @switch (refused.kind) {
            @case ('stale') {
              <clg-alert data-testid="stale">
                {{ 'scheduler.configuration.stale.message' | transloco }}
              </clg-alert>
              <div>
                <button clgButton type="button" data-testid="reload" (click)="load()">
                  {{ 'scheduler.configuration.stale.reload' | transloco }}
                </button>
              </div>
            }
            @case ('has-appointments') {
              <clg-alert data-testid="has-appointments">
                {{
                  'scheduler.configuration.hasAppointments' | transloco: { count: refused.count }
                }}
              </clg-alert>
            }
            @default {
              <clg-alert data-testid="rejected">
                {{ 'scheduler.configuration.errors.rejected' | transloco }}
              </clg-alert>
            }
          }
        }

        <div class="flex justify-end">
          <button
            clgButton
            type="button"
            variant="primary"
            data-testid="save"
            [attr.aria-disabled]="saving() ? true : null"
            (click)="save()"
          >
            {{ 'common.actions.save' | transloco }}
          </button>
        </div>
      }
    </clg-section-card>
  `,
})
export class CenterSettingsCard {
  private readonly api = inject(SchedulerApi);
  private readonly language = inject(LanguageService);
  private readonly toasts = inject(ToastService);
  private readonly writeErrors = inject(WriteErrors);
  private readonly formErrors = inject(FormErrorsService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly centerId = input.required<string>();

  protected readonly midnight = MIDNIGHT;
  protected readonly slotOptions: readonly ClgSelectOption[] = SLOT_MINUTES.map((minutes) => ({
    value: String(minutes),
    labelKey: `scheduler.configuration.slots.${minutes}`,
  }));
  protected readonly slot = new FormControl('', { nonNullable: true });

  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly saving = signal(false);
  protected readonly problem = signal<SaveProblem | null>(null);
  protected readonly draft = signal<CenterDraft | null>(null);
  /** The configuration as the server has it. */
  private readonly saved = signal<{ version: number; content: string } | null>(null);

  /** Messages show from the first Save on, then follow every change. */
  private readonly checked = signal(false);
  protected readonly errors = computed(() => {
    const draft = this.draft();
    return this.checked() && draft ? checkDraft(draft) : null;
  });

  protected readonly openDays = computed(
    () => this.draft()?.days?.filter((day) => day.open).length ?? 0,
  );
  protected readonly dayNames = computed(() => {
    const format = new Intl.DateTimeFormat(this.language.language() === 'ar' ? 'ar-EG' : 'en-GB', {
      weekday: 'long',
      timeZone: 'UTC',
    });
    return Array.from({ length: 7 }, (_, i) => format.format(SATURDAY + i * DAY_MS));
  });

  readonly dirty = computed(() => {
    const draft = this.draft();
    return draft !== null && contentOf(draft) !== this.saved()?.content;
  });

  /** The running load or save; a new one replaces it. */
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.centerId();
      untracked(() => this.load());
    });
    this.slot.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      this.draft.update(
        (draft) => draft && { ...draft, slotMinutes: value ? Number(value) : null },
      );
    });
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      this.formErrors.clear();
    });
  }

  /** Reads the center again; what was entered is dropped. */
  load(): void {
    this.request?.unsubscribe();
    this.formErrors.clear();
    this.draft.set(null);
    this.saved.set(null);
    this.problem.set(null);
    this.saving.set(false);
    this.loadFailed.set(false);
    this.loading.set(true);
    this.request = this.api.centerConfig(this.centerId()).subscribe({
      next: (config) => {
        this.loading.set(false);
        this.show(config);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      },
    });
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
    if (draft.slotMinutes === null || checkDraft(draft).any) {
      this.focus('[aria-invalid="true"]');
      return;
    }
    this.saving.set(true);
    this.request = this.api
      .saveCenterConfig({
        centerId: this.centerId(),
        defaultSlotMinutes: draft.slotMinutes,
        days: toDays(draft.days),
        version: saved.version,
      })
      .subscribe({
        next: (config) => {
          this.saving.set(false);
          this.show(config);
          this.toasts.success('scheduler.configuration.saved');
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.problem.set(this.problemOf(error));
        },
      });
  }

  protected setHours(): void {
    this.setDays(() => closedWeek());
    this.focus('[data-testid="day-open"]');
  }

  protected toggle(day: number, event: Event): void {
    const open = (event.target as HTMLInputElement).checked;
    this.setDay(day, ({ periods }) => ({
      open,
      periods: open && periods.length === 0 ? [newPeriod()] : periods,
    }));
  }

  protected addPeriod(day: number): void {
    const period = newPeriod();
    this.setPeriods(day, (periods) => [...periods, period]);
    this.focus(`[data-period="${period.id}"] input`);
  }

  protected removePeriod(day: number, id: number): void {
    this.setPeriods(day, (periods) => periods.filter((period) => period.id !== id));
    // The pressed button is gone: stay in the same day.
    this.focus(`[data-testid="add-period"][aria-describedby="${this.dayId(day)}"]`);
  }

  protected setTime(
    day: number,
    id: number,
    time: Partial<Pick<PeriodDraft, 'from' | 'to'>>,
  ): void {
    this.setPeriods(day, (periods) =>
      periods.map((period) => (period.id === id ? { ...period, ...time } : period)),
    );
  }

  protected copyToOtherDays(source: number): void {
    this.setDays((days) =>
      days.map((day, index) =>
        day.open && index !== source
          ? { ...day, periods: days[source].periods.map(({ from, to }) => newPeriod(from, to)) }
          : day,
      ),
    );
    this.toasts.success('scheduler.configuration.copied');
  }

  protected dayId(day: number): string {
    return `clg-center-day-${day}`;
  }

  private show(config: CenterConfig): void {
    const draft = toDraft(config);
    this.saved.set({ version: config.version, content: contentOf(draft) });
    this.checked.set(false);
    this.slot.setValue(draft.slotMinutes === null ? '' : String(draft.slotMinutes), {
      emitEvent: false,
    });
    this.draft.set(draft);
  }

  /** null when the error was already shown as a toast. */
  private problemOf(error: unknown): SaveProblem | null {
    if (error instanceof HttpErrorResponse && error.status === 412) {
      return { kind: 'stale' };
    }
    const count = affectedCountOf(error);
    if (count !== null) {
      return { kind: 'has-appointments', count };
    }
    return this.writeErrors.handle(error).onField ? { kind: 'rejected' } : null;
  }

  private setDays(change: (days: DayDraft[]) => DayDraft[]): void {
    this.draft.update((draft) => draft && { ...draft, days: change(draft.days ?? []) });
  }

  private setDay(index: number, change: (day: DayDraft) => DayDraft): void {
    this.setDays((days) => days.map((day, i) => (i === index ? change(day) : day)));
  }

  private setPeriods(index: number, change: (periods: PeriodDraft[]) => PeriodDraft[]): void {
    this.setDay(index, (day) => ({ ...day, periods: change(day.periods) }));
  }

  /** Focuses the first match once the current change is on the page. */
  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
