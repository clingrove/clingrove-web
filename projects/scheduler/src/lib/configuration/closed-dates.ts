import { InjectionToken } from '@angular/core';
import { Language } from '@clingrove/i18n';

import { cairoTime, cairoToday } from '../data/schedule-time';
import { SchedulerCenter } from '../data/scheduler-centers';
import { LocalDate, LocalTime } from '../data/scheduler.models';

/** Today in Cairo, asked for on every use: the page may stay open past midnight. */
export const TODAY = new InjectionToken<() => LocalDate>('TODAY', {
  providedIn: 'root',
  factory: () => () => cairoToday(),
});

/** The time now in Cairo, where the centers are; asked for on every use. */
export const NOW_TIME = new InjectionToken<() => LocalTime>('NOW_TIME', {
  providedIn: 'root',
  factory: () => () => cairoTime(),
});

/** What became of the closed date in one center. */
export interface CenterResult {
  center: SchedulerCenter;
  outcome: 'closed' | 'already' | 'refused' | 'failed';
  /** Appointments that blocked the date; only for `refused`. */
  count: number;
}

export type DateError = 'dateRequired' | 'past' | 'duplicate';

/** Pass no closed dates when a date that is already closed is fine. */
export function checkDate(
  date: string,
  today: LocalDate,
  closed: readonly LocalDate[],
): DateError | null {
  // A date field allows years of up to six digits.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return 'dateRequired';
  }
  if (date < today) {
    return 'past';
  }
  return closed.includes(date) ? 'duplicate' : null;
}

/** The date with its weekday, e.g. "Saturday 7 March 2026". */
export function dateLabel(date: LocalDate, language: Language): string {
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.parse(`${date}T00:00:00Z`));
}
