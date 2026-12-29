import { isValidPeriod, overlapOf } from '../data/schedule-time';
import { Period, WeekPeriods } from '../data/scheduler.models';

/*
 * The edited week of a center or a doctor and its checks, without any UI.
 */

export const SLOT_MINUTES: readonly number[] = [10, 15, 20, 30, 45, 60];

/** What a time field shows for an end at midnight: it has no 24:00. */
export const MIDNIGHT = '00:00';
const END_OF_DAY = '24:00';

export interface PeriodDraft {
  /** Keeps the row (and the focus in it) when other rows change. */
  id: number;
  /** Text of the time fields; empty until a whole time is entered. */
  from: string;
  to: string;
}

export interface DayDraft {
  open: boolean;
  /** Kept while the day is closed, so opening it again brings them back. */
  periods: PeriodDraft[];
}

/** A translation key with its parameters. */
export interface DraftError {
  key: string;
  params?: Record<string, unknown>;
}

export interface PeriodErrors {
  from?: DraftError;
  to?: DraftError;
}

export interface WeekErrors {
  /** By index of the day: an open day without a period. */
  days: Readonly<Record<number, DraftError | undefined>>;
  /** By id of the period. */
  periods: Readonly<Record<number, PeriodErrors | undefined>>;
  any: boolean;
}

let nextId = 1;

export function newPeriod(from = '', to = ''): PeriodDraft {
  return { id: nextId++, from, to };
}

export function closedWeek(): DayDraft[] {
  return Array.from({ length: 7 }, () => ({ open: false, periods: [] }));
}

export function toWeek(days: WeekPeriods): DayDraft[] {
  return days.map((periods) => ({
    open: periods.length > 0,
    periods: periods.map(({ from, to }) => newPeriod(from, to === END_OF_DAY ? MIDNIGHT : to)),
  }));
}

/** The days to save, each in time order. */
export function toDays(days: readonly DayDraft[] | null): WeekPeriods | null {
  return (
    days?.map((day) =>
      day.open ? day.periods.map(toPeriod).sort((a, b) => a.from.localeCompare(b.from)) : [],
    ) ?? null
  );
}

/** Same value, same content: ids and the kept periods of closed days do not count. */
export function weekContent(days: readonly DayDraft[] | null): unknown {
  return days?.map((day) => (day.open ? day.periods.map(({ from, to }) => [from, to]) : null));
}

/** `checkPeriod` adds checks for a period that is fine by itself and within its day. */
export function checkWeek(
  week: readonly DayDraft[] | null,
  noPeriodError: string,
  checkPeriod: (period: Period, day: number) => PeriodErrors | null = () => null,
): WeekErrors {
  const days: Record<number, DraftError> = {};
  const periods: Record<number, PeriodErrors> = {};
  week?.forEach((day, index) => {
    if (!day.open) {
      return;
    }
    if (day.periods.length === 0) {
      days[index] = draftError(noPeriodError);
    }
    const checked: Period[] = [];
    for (const row of day.periods) {
      const period = toPeriod(row);
      if (!row.from || !row.to) {
        periods[row.id] = {
          ...(row.from ? {} : { from: draftError('timeRequired') }),
          ...(row.to ? {} : { to: draftError('timeRequired') }),
        };
      } else if (!isValidPeriod(period)) {
        periods[row.id] = { to: draftError('endAfterStart') };
      } else {
        const other = checked.find((item) => overlapOf(item, period));
        const found = other
          ? { from: draftError('overlap', { period: rangeText(other) }) }
          : checkPeriod(period, index);
        if (found) {
          periods[row.id] = found;
        }
        checked.push(period);
      }
    }
  });
  return {
    days,
    periods,
    any: Object.keys(days).length > 0 || Object.keys(periods).length > 0,
  };
}

function toPeriod({ from, to }: PeriodDraft): Period {
  return { from, to: to === MIDNIGHT ? END_OF_DAY : to };
}

/** Isolated left to right, so an Arabic sentence does not swap the two times; never broken. */
export function rangeText({ from, to }: Period): string {
  return `\u{2066}${from}\u{2060}–\u{2060}${to}\u{2069}`;
}

export function draftError(name: string, params?: Record<string, unknown>): DraftError {
  return { key: `scheduler.configuration.errors.${name}`, params };
}
