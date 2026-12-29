import { Language } from '@clingrove/i18n';

import { dateLabel } from '../configuration/closed-dates';
import { addDays, addMonths, monthRange, weekRange } from '../data/schedule-time';
import { LocalDate } from '../data/scheduler.models';

export const SCHEDULE_VIEWS = ['day', 'week', 'month'] as const;
export type ScheduleView = (typeof SCHEDULE_VIEWS)[number];

/** Both ends included. */
export interface DateRange {
  from: LocalDate;
  to: LocalDate;
}

/** The dates a view shows around a date; a week is Saturday to Friday. */
export function rangeOf(view: ScheduleView, date: LocalDate): DateRange {
  switch (view) {
    case 'day':
      return { from: date, to: date };
    case 'week':
      return weekRange(date);
    case 'month':
      return monthRange(date);
  }
}

/** The date one day, week or month later (1) or earlier (-1). */
export function stepDate(view: ScheduleView, date: LocalDate, step: 1 | -1): LocalDate {
  switch (view) {
    case 'day':
      return addDays(date, step);
    case 'week':
      return addDays(date, 7 * step);
    case 'month':
      return addMonths(date, step);
  }
}

/** "Saturday 7 March 2026", "7–13 March 2026" or "March 2026". */
export function rangeTitle(
  view: ScheduleView,
  { from, to }: DateRange,
  language: Language,
): string {
  if (view === 'day') {
    return dateLabel(from, language);
  }
  const format = new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', {
    ...(view === 'week' ? { day: 'numeric' } : {}),
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const utc = (date: LocalDate) => Date.parse(`${date}T00:00:00Z`);
  return view === 'week' ? format.formatRange(utc(from), utc(to)) : format.format(utc(from));
}
