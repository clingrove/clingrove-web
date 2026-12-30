import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgSwitch, ToastService } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { WeekPeriods } from '../data/scheduler.models';
import { TimeField } from './time-field';
import { DayDraft, MIDNIGHT, PeriodDraft, WeekErrors, newPeriod } from './week-hours';

/** Paths for a 24×24 outline icon, like the menu icons. */
const ICONS = {
  add: 'M12 5v14M5 12h14',
  copy: 'M8 8V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2M6 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z',
  remove:
    'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2',
} as const;

/** 2026-01-03 is a Saturday, the first day of the week. */
const SATURDAY = Date.UTC(2026, 0, 3);
const DAY_MS = 86_400_000;

let nextId = 0;

/** Seven day rows, Saturday first: open or closed, with the periods of each open day. */
@Component({
  selector: 'clg-week-editor',
  imports: [ClgButton, ClgSwitch, TimeField, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let shown = errors();
    <div class="flex flex-col gap-3">
      <div class="flex flex-col gap-0.5">
        <h4 class="font-semibold text-ink-900">
          {{ textsKey() + '.hours' | transloco }}
        </h4>
        <p class="text-sm text-ink-600">
          {{ textsKey() + '.hoursHint' | transloco }}
        </p>
      </div>
      <div
        class="flex flex-col divide-y divide-ink-200 overflow-hidden rounded-lg border border-ink-200 xl:grid xl:grid-cols-[10.5rem_auto_1fr] xl:gap-x-4"
      >
        @for (day of days(); track $index; let d = $index) {
          @let dayError = shown?.days?.[d];
          @let closed = isClosed(d);
          @let open = day.open && !closed;
          <div
            class="grid gap-x-4 gap-y-1 px-4 py-2 transition-colors xl:col-span-full xl:grid-cols-subgrid"
            [class.bg-ink-50]="!open"
            [class.max-xl:grid-cols-[1fr_auto]]="!open"
            role="group"
            data-testid="day"
            [attr.aria-labelledby]="dayId(d)"
          >
            @if (closed) {
              <p
                class="flex min-h-11 items-center font-semibold text-ink-600 xl:min-h-10"
                [id]="dayId(d)"
              >
                {{ dayNames()[d] }}
              </p>
            } @else {
              <label class="flex min-h-11 cursor-pointer items-center gap-3 self-start xl:min-h-10">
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
            }
            @if (closed) {
              <p class="flex items-center text-sm text-ink-600" data-testid="center-closed">
                {{ 'scheduler.configuration.doctor.centerClosed' | transloco }}
              </p>
            } @else if (day.open) {
              <div class="flex min-w-0 flex-col gap-2">
                @for (period of day.periods; track period.id; let p = $index) {
                  @let fromError = shown?.periods?.[period.id]?.from;
                  @let toError = shown?.periods?.[period.id]?.to;
                  <!-- On a phone Remove is on the line of the labels: beside the fields, AM/PM would be cut off. -->
                  <div
                    class="relative grid grid-cols-[repeat(auto-fit,minmax(7.75rem,1fr))] items-start gap-2 max-sm:pt-5 max-sm:first:-mt-1 sm:flex sm:gap-3"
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
                      [error]="fromError ? (fromError.key | transloco: fromError.params) : null"
                      (valueChange)="setTime(d, period.id, { from: $event })"
                    />
                    <clg-time-field
                      labelKey="scheduler.configuration.center.to"
                      data-testid="to"
                      [value]="period.to"
                      [hintKey]="
                        period.to === midnight ? 'scheduler.configuration.center.midnight' : null
                      "
                      [error]="toError ? (toError.key | transloco: toError.params) : null"
                      (valueChange)="setTime(d, period.id, { to: $event })"
                    />
                    <button
                      type="button"
                      class="absolute end-0 top-0 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-danger-50 hover:text-danger-700 focus-visible:outline-2 focus-visible:outline-danger-700 sm:static sm:ms-auto sm:size-10"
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
              <div class="-ms-2 flex flex-wrap items-start self-start xl:ms-0">
                <button
                  clgButton
                  type="button"
                  variant="ghost"
                  class="px-2!"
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
                    class="px-2!"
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
                {{ textsKey() + '.closed' | transloco }}
              </p>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class WeekEditor {
  private readonly language = inject(LanguageService);
  private readonly toasts = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly days = model.required<DayDraft[]>();
  readonly errors = input<WeekErrors | null>(null);
  /** Where the texts `hours`, `hoursHint` and `closed` are. */
  readonly textsKey = input.required<string>();
  /** For a doctor's week: the days the center is closed are read-only. */
  readonly centerDays = input<WeekPeriods | null>(null);

  protected readonly id = `clg-week-${nextId++}`;
  protected readonly midnight = MIDNIGHT;
  protected readonly icons = ICONS;
  protected readonly openDays = computed(
    () => this.days().filter((day, index) => day.open && !this.isClosed(index)).length,
  );
  protected readonly dayNames = computed(() => {
    const format = new Intl.DateTimeFormat(this.language.language() === 'ar' ? 'ar-EG' : 'en-GB', {
      weekday: 'long',
      timeZone: 'UTC',
    });
    return Array.from({ length: 7 }, (_, i) => format.format(SATURDAY + i * DAY_MS));
  });

  /** The center is closed that day, whatever the doctor's hours were. */
  protected isClosed(day: number): boolean {
    return this.centerDays()?.[day]?.length === 0;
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
        index !== source && day.open && !this.isClosed(index)
          ? { ...day, periods: days[source].periods.map(({ from, to }) => newPeriod(from, to)) }
          : day,
      ),
    );
    this.toasts.success('scheduler.configuration.copied');
  }

  protected dayId(day: number): string {
    return `${this.id}-day-${day}`;
  }

  private setDays(change: (days: DayDraft[]) => DayDraft[]): void {
    this.days.update(change);
  }

  private setDay(index: number, change: (day: DayDraft) => DayDraft): void {
    this.setDays((days) => days.map((day, i) => (i === index ? change(day) : day)));
  }

  private setPeriods(index: number, change: (periods: PeriodDraft[]) => PeriodDraft[]): void {
    this.setDay(index, (day) => ({ ...day, periods: change(day.periods) }));
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
