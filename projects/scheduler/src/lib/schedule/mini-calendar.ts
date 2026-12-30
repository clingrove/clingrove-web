import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { dateLabel } from '../configuration/closed-dates';
import { addDays, addMonths, datesBetween, monthRange, weekRange } from '../data/schedule-time';
import { LocalDate } from '../data/scheduler.models';
import { DateRange } from './schedule-range';

interface MiniDay {
  date: LocalDate;
  number: string;
  /** With weekday, month and year: the name of the button. */
  label: string;
  today: boolean;
  /** One of the dates the schedule shows. */
  shown: boolean;
  /** Classes of the band behind the shown dates. */
  band: string;
  /** Classes of the circle around the number. */
  dot: string;
}

const STEPS: Record<string, number> = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 };

const ARROW =
  'flex size-10 items-center justify-center rounded-md text-ink-700 hover:bg-forest-50 focus-visible:outline-2 focus-visible:outline-forest-700';

/**
 * One month to pick a date from, weeks from Saturday. The dates the schedule shows are marked
 * (also for a screen reader: pressed), today is ringed and bold. It only says which date was
 * picked; the parent goes there.
 *
 * Keyboard: one Tab stop; the arrows move by a day or a week, into the next month too.
 */
@Component({
  selector: 'clg-mini-calendar',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      role="group"
      data-testid="mini-calendar"
      [attr.aria-label]="'scheduler.schedule.goToDate' | transloco"
    >
      <div class="flex items-center justify-between gap-2">
        <button
          type="button"
          class="${ARROW}"
          data-testid="mini-previous"
          [attr.aria-label]="'scheduler.schedule.previous.month' | transloco"
          (click)="shift(-1)"
        >
          <svg
            class="size-5 rtl:-scale-x-100"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path d="m12.5 5-5 5 5 5" />
          </svg>
        </button>
        <p class="text-sm font-semibold text-ink-900" aria-live="polite" data-testid="mini-title">
          {{ title() }}
        </p>
        <button
          type="button"
          class="${ARROW}"
          data-testid="mini-next"
          [attr.aria-label]="'scheduler.schedule.next.month' | transloco"
          (click)="shift(1)"
        >
          <svg
            class="size-5 rtl:-scale-x-100"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path d="m7.5 5 5 5-5 5" />
          </svg>
        </button>
      </div>
      <!-- Every day button has its full name, so the short weekdays are for the eye only. -->
      <div
        class="grid grid-cols-7 pt-1 text-center text-xs font-medium text-ink-600"
        aria-hidden="true"
      >
        @for (name of weekdays(); track $index) {
          <span class="py-1">{{ name }}</span>
        }
      </div>
      <div class="grid grid-cols-7 gap-y-0.5">
        @for (day of days(); track day.date) {
          <button
            type="button"
            class="group flex h-10 cursor-pointer items-center justify-center text-sm outline-none"
            data-testid="mini-day"
            [class]="day.band"
            [attr.data-day]="day.date"
            [attr.aria-label]="day.label"
            [attr.aria-current]="day.today ? 'date' : null"
            [attr.aria-pressed]="day.shown"
            [tabindex]="day.date === tabStop() ? 0 : -1"
            (click)="pick.emit(day.date)"
            (keydown)="onKey($event)"
          >
            <span
              class="flex size-9 items-center justify-center rounded-full group-focus-visible:outline-2 group-focus-visible:outline-offset-1 group-focus-visible:outline-forest-700"
              [class]="day.dot"
              >{{ day.number }}</span
            >
          </button>
        }
      </div>
    </div>
  `,
})
export class MiniCalendar {
  private readonly language = inject(LanguageService);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** The date the schedule is at: its month is shown, until the arrows change it. */
  readonly date = input.required<LocalDate>();
  /** The dates the schedule shows; null to mark none (a whole month is in the title already). */
  readonly range = input<DateRange | null>(null);
  readonly today = input.required<LocalDate>();
  readonly pick = output<LocalDate>();

  /** First day of the shown month. */
  private readonly month = linkedSignal(() => monthRange(this.date()).from);
  /** Where the arrow keys are. */
  private readonly cursor = linkedSignal(() => this.date());

  private readonly locale = computed(() => (this.language.language() === 'ar' ? 'ar-EG' : 'en-GB'));

  protected readonly title = computed(() =>
    new Intl.DateTimeFormat(this.locale(), {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(utc(this.month())),
  );

  private readonly dates = computed(() => {
    const { from, to } = monthRange(this.month());
    return datesBetween(weekRange(from).from, weekRange(to).to);
  });

  protected readonly weekdays = computed(() => {
    const format = new Intl.DateTimeFormat(this.locale(), { weekday: 'narrow', timeZone: 'UTC' });
    return this.dates()
      .slice(0, 7)
      .map((date) => format.format(utc(date)));
  });

  protected readonly days = computed<MiniDay[]>(() => {
    const number = new Intl.DateTimeFormat(this.locale(), { day: 'numeric', timeZone: 'UTC' });
    const month = monthRange(this.month());
    const range = this.range();
    const single = range !== null && range.from === range.to;
    return this.dates().map((date, i) => {
      const shown = range !== null && date >= range.from && date <= range.to;
      const today = date === this.today();
      const band =
        shown && !single
          ? [
              'bg-forest-50',
              date === range.from || i % 7 === 0 ? 'rounded-s-full' : '',
              date === range.to || i % 7 === 6 ? 'rounded-e-full' : '',
            ].join(' ')
          : '';
      const dot = [
        shown && single
          ? 'bg-forest-700 font-semibold text-white'
          : 'group-hover:bg-forest-100 ' +
            (shown
              ? 'font-semibold text-forest-800'
              : date < month.from || date > month.to
                ? 'text-ink-500'
                : 'text-ink-900'),
        today ? 'font-bold ring-2 ring-forest-700 ring-inset' : '',
      ].join(' ');
      return {
        date,
        number: number.format(utc(date)),
        label: dateLabel(date, this.language.language()),
        today,
        shown,
        band,
        dot,
      };
    });
  });

  /** The one day that Tab reaches. */
  protected readonly tabStop = computed(() =>
    this.dates().includes(this.cursor()) ? this.cursor() : this.month(),
  );

  protected shift(months: 1 | -1): void {
    this.month.update((month) => addMonths(month, months));
  }

  protected onKey(event: KeyboardEvent): void {
    const step = STEPS[event.key];
    const from = (event.target as HTMLElement).dataset['day'];
    if (!step || !from) {
      return;
    }
    event.preventDefault();
    // Left is the day after in Arabic.
    const sideways = Math.abs(step) === 1 && this.language.direction() === 'rtl' ? -step : step;
    const next = addDays(from, sideways);
    this.cursor.set(next);
    if (!this.dates().includes(next)) {
      this.month.set(monthRange(next).from);
    }
    afterNextRender(
      () => this.element.nativeElement.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus(),
      { injector: this.injector },
    );
  }
}

function utc(date: LocalDate): number {
  return Date.parse(`${date}T00:00:00Z`);
}
