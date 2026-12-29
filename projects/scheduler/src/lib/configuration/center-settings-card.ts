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
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  CLG_MENU_ICONS,
  ClgButton,
  ClgCheckChip,
  ClgEmptyState,
  ClgSectionCard,
  ClgSwitch,
  FormErrorsService,
  ToastService,
  WriteErrors,
} from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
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

/** Paths for a 24×24 outline icon, like the menu icons. */
const ICONS = {
  schedule: CLG_MENU_ICONS['schedule'],
  add: 'M12 5v14M5 12h14',
  copy: 'M8 8V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2M6 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z',
  remove:
    'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2',
} as const;

/** 2026-01-03 is a Saturday, the first day of the week. */
const SATURDAY = Date.UTC(2026, 0, 3);
const DAY_MS = 86_400_000;

/** "Center settings": default slot length, open days and hours of one center. */
@Component({
  selector: 'clg-center-settings-card',
  imports: [
    ClgAlert,
    ClgButton,
    ClgCheckChip,
    ClgEmptyState,
    ClgSectionCard,
    ClgSwitch,
    TimeField,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <clg-section-card titleKey="scheduler.configuration.center.title">
      @if (loading()) {
        <div class="flex flex-col gap-4" aria-hidden="true" data-testid="settings-skeleton">
          <div
            class="h-9 w-72 max-w-full animate-pulse rounded-md bg-ink-100 motion-reduce:animate-none"
          ></div>
          @for (row of dayNames(); track $index) {
            <div class="h-14 animate-pulse rounded-md bg-ink-100 motion-reduce:animate-none"></div>
          }
        </div>
        <p class="sr-only" role="status">{{ 'common.loading' | transloco }}</p>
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
        <div class="flex flex-col gap-8" [attr.inert]="saving() ? '' : null">
          @let slotError = slotMessage();
          <div
            class="flex flex-col gap-3"
            role="radiogroup"
            aria-labelledby="clg-slot-label"
            data-testid="slot"
            [attr.aria-invalid]="slotError ? true : null"
            [attr.aria-describedby]="slotError ? 'clg-slot-hint clg-slot-error' : 'clg-slot-hint'"
          >
            <div class="flex flex-col gap-0.5">
              <h4 class="font-semibold text-ink-900" id="clg-slot-label">
                {{ 'scheduler.configuration.center.slot' | transloco }}
              </h4>
              <p class="text-sm text-ink-600" id="clg-slot-hint">
                {{ 'scheduler.configuration.center.slotHint' | transloco }}
              </p>
            </div>
            <div class="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
              @for (minutes of slotMinutes; track minutes) {
                <label clgCheckChip class="tabular-nums">
                  <input
                    type="radio"
                    name="clg-slot"
                    [value]="minutes"
                    [checked]="form.slotMinutes === minutes"
                    (change)="setSlot(minutes)"
                  />
                  <span>{{ 'scheduler.configuration.slots.' + minutes | transloco }}</span>
                </label>
              }
            </div>
            @if (slotError) {
              <p class="text-sm text-danger-700" id="clg-slot-error" data-testid="slot-error">
                {{ slotError }}
              </p>
            }
          </div>

          @if (form.days; as days) {
            <div class="flex flex-col gap-3">
              <div class="flex flex-col gap-0.5">
                <h4 class="font-semibold text-ink-900">
                  {{ 'scheduler.configuration.center.hours' | transloco }}
                </h4>
                <p class="text-sm text-ink-600">
                  {{ 'scheduler.configuration.center.hoursHint' | transloco }}
                </p>
              </div>
              <div
                class="flex flex-col divide-y divide-ink-200 overflow-hidden rounded-lg border border-ink-200"
              >
                @for (day of days; track $index; let d = $index) {
                  @let dayError = shown?.days?.[d];
                  <div
                    class="grid gap-x-6 gap-y-3 px-4 py-3 transition-colors xl:grid-cols-[10rem_1fr_auto]"
                    [class.bg-ink-50]="!day.open"
                    [class.max-xl:grid-cols-[1fr_auto]]="!day.open"
                    role="group"
                    data-testid="day"
                    [attr.aria-labelledby]="dayId(d)"
                  >
                    <label
                      class="flex min-h-11 cursor-pointer items-center gap-3 self-start xl:min-h-10"
                    >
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
                      <span
                        class="font-semibold"
                        [class]="day.open ? 'text-forest-800' : 'text-ink-600'"
                        [id]="dayId(d)"
                        >{{ dayNames()[d] }}</span
                      >
                    </label>

                    @if (day.open) {
                      <div class="flex min-w-0 flex-col gap-3">
                        @for (period of day.periods; track period.id; let p = $index) {
                          @let fromError = shown?.periods?.[period.id]?.from;
                          @let toError = shown?.periods?.[period.id]?.to;
                          <div
                            class="grid grid-cols-[1fr_1fr_auto] items-start gap-2 sm:flex sm:gap-4"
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
                              type="button"
                              class="mt-6 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-danger-50 hover:text-danger-700 focus-visible:outline-2 focus-visible:outline-danger-700 sm:mt-0 sm:size-10"
                              data-testid="remove-period"
                              [attr.aria-label]="
                                'scheduler.configuration.center.removePeriod'
                                  | transloco: { day: dayNames()[d], n: p + 1 }
                              "
                              [attr.title]="'scheduler.configuration.center.remove' | transloco"
                              (click)="removePeriod(d, period.id)"
                            >
                              <svg
                                class="size-5 shrink-0"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.5"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                              >
                                <path [attr.d]="icons.remove" />
                              </svg>
                            </button>
                          </div>
                        } @empty {
                          @if (!dayError) {
                            <p class="flex min-h-10 items-center text-sm text-ink-600">
                              {{ 'scheduler.configuration.center.noPeriods' | transloco }}
                            </p>
                          }
                        }
                        @if (dayError) {
                          <p
                            class="flex min-h-10 items-center text-sm text-danger-700"
                            data-testid="day-error"
                            [id]="dayId(d) + '-error'"
                          >
                            {{ dayError.key | transloco }}
                          </p>
                        }
                      </div>
                      <div
                        class="-ms-4 flex flex-wrap items-start gap-x-1 self-start xl:ms-0 xl:flex-col min-[85rem]:flex-row"
                      >
                        <button
                          clgButton
                          type="button"
                          variant="ghost"
                          data-testid="add-period"
                          [attr.aria-describedby]="dayId(d)"
                          (click)="addPeriod(d)"
                        >
                          <svg
                            class="size-4 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            aria-hidden="true"
                          >
                            <path [attr.d]="icons.add" />
                          </svg>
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
                            <svg
                              class="size-4 shrink-0"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              stroke-width="1.5"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              aria-hidden="true"
                            >
                              <path [attr.d]="icons.copy" />
                            </svg>
                            {{ 'scheduler.configuration.center.copy' | transloco }}
                          </button>
                        }
                      </div>
                    } @else {
                      <p class="flex items-center text-sm text-ink-600">
                        {{ 'scheduler.configuration.center.closed' | transloco }}
                      </p>
                    }
                  </div>
                }
              </div>
            </div>
          } @else {
            <clg-empty-state
              data-testid="hours-not-set"
              titleKey="scheduler.configuration.notSet.title"
              messageKey="scheduler.configuration.notSet.message"
            >
              <span
                clgEmptyStateIcon
                class="mb-1 flex size-12 items-center justify-center rounded-full bg-forest-50 text-forest-700"
              >
                <svg
                  class="size-6 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path [attr.d]="icons.schedule" />
                </svg>
              </span>
              <button
                clgButton
                type="button"
                variant="accent"
                class="mt-2"
                data-testid="set-hours"
                (click)="setHours()"
              >
                {{ 'scheduler.configuration.notSet.action' | transloco }}
              </button>
            </clg-empty-state>
          }
        </div>

        <!-- Stays in view on a long form, with the answer to the last save next to the button. -->
        <div
          class="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-col gap-3 rounded-b-lg border-t border-ink-200 bg-surface px-4 py-3 md:-mx-6 md:-mb-6 md:px-6"
        >
          @if (problem(); as refused) {
            @switch (refused.kind) {
              @case ('stale') {
                <div class="flex flex-wrap items-center gap-3">
                  <clg-alert class="min-w-0 flex-1 basis-72" data-testid="stale">
                    {{ 'scheduler.configuration.stale.message' | transloco }}
                  </clg-alert>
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
          <div class="flex items-center justify-end gap-4">
            <p class="me-auto text-sm text-ink-700" role="status" data-testid="unsaved">
              @if (dirty()) {
                <span class="flex items-center gap-2">
                  <span class="size-2 shrink-0 rounded-full bg-gold-500" aria-hidden="true"></span>
                  {{ 'scheduler.configuration.unsaved' | transloco }}
                </span>
              }
            </p>
            <button
              clgButton
              type="button"
              variant="primary"
              class="min-h-11 min-w-28 md:min-h-0"
              data-testid="save"
              [attr.aria-disabled]="saving() ? true : null"
              (click)="save()"
            >
              {{ 'common.actions.save' | transloco }}
            </button>
          </div>
        </div>
      }
    </clg-section-card>
  `,
})
export class CenterSettingsCard {
  private readonly api = inject(SchedulerApi);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toasts = inject(ToastService);
  private readonly writeErrors = inject(WriteErrors);
  private readonly formErrors = inject(FormErrorsService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly centerId = input.required<string>();

  protected readonly midnight = MIDNIGHT;
  protected readonly icons = ICONS;
  protected readonly slotMinutes = SLOT_MINUTES;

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

  /** The form's own message, else the server's for this field. */
  protected readonly slotMessage = computed(() => {
    this.language.language();
    const error = this.errors()?.slot;
    return error
      ? this.transloco.translate(error.key)
      : (this.formErrors.errors()['defaultSlotMinutes'] ?? null);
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

  protected setSlot(slotMinutes: number): void {
    this.formErrors.clear('defaultSlotMinutes');
    this.draft.update((draft) => draft && { ...draft, slotMinutes });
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
