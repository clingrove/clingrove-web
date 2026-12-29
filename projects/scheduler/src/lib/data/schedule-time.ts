import { LocalDate, LocalTime, Period } from './scheduler.models';

/*
 * Pure date and time helpers. Dates and times are Cairo wall-clock text; date arithmetic runs in
 * UTC on the calendar day alone, so the browser's time zone never changes a result.
 */

const DAY_MS = 86_400_000;
const TIME = /^(?:([01]\d|2[0-3]):([0-5]\d)|24:00)$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Minutes since midnight; "24:00" is 1440. */
export function toMinutes(time: LocalTime): number {
  if (!TIME.test(time)) {
    throw new RangeError(`Not an HH:mm time: ${time}`);
  }
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function toTime(minutes: number): LocalTime {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** True when both times are valid and the period ends after it starts, on the same day. */
export function isValidPeriod({ from, to }: Period): boolean {
  return TIME.test(from) && TIME.test(to) && toMinutes(from) < toMinutes(to);
}

/** The bookable slots of a period. A remainder shorter than a slot is not bookable. */
export function slotsOfPeriod(period: Period, slotMinutes: number): Period[] {
  if (!Number.isInteger(slotMinutes) || slotMinutes <= 0) {
    throw new RangeError(`Not a slot length: ${slotMinutes}`);
  }
  const end = toMinutes(period.to);
  const slots: Period[] = [];
  for (let start = toMinutes(period.from); start + slotMinutes <= end; start += slotMinutes) {
    slots.push({ from: toTime(start), to: toTime(start + slotMinutes) });
  }
  return slots;
}

/** The slots of a day with split shifts, in time order. No slot spans the break. */
export function slotsOfDay(periods: readonly Period[], slotMinutes: number): Period[] {
  return [...periods]
    .sort((a, b) => toMinutes(a.from) - toMinutes(b.from))
    .flatMap((period) => slotsOfPeriod(period, slotMinutes));
}

/** The time two periods share, or null. Periods that only touch do not overlap. */
export function overlapOf(a: Period, b: Period): Period | null {
  const from = Math.max(toMinutes(a.from), toMinutes(b.from));
  const to = Math.min(toMinutes(a.to), toMinutes(b.to));
  return from < to ? { from: toTime(from), to: toTime(to) } : null;
}

function toUtc(date: LocalDate): number {
  const ms = DATE.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
  // Date.parse may roll 2026-02-30 over to March: only a date that reads back the same is real.
  if (Number.isNaN(ms) || fromUtc(ms) !== date) {
    throw new RangeError(`Not a YYYY-MM-DD date: ${date}`);
  }
  return ms;
}

function fromUtc(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** Every date of the range, both ends included; empty when `to` is before `from`. */
export function datesBetween(from: LocalDate, to: LocalDate): LocalDate[] {
  const count = Math.max(0, (toUtc(to) - toUtc(from)) / DAY_MS + 1);
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

/** Index into WeekPeriods: Saturday 0 … Friday 6. */
export function weekdayIndex(date: LocalDate): number {
  return (new Date(toUtc(date)).getUTCDay() + 1) % 7;
}

/** The week that holds the date, Saturday to Friday. */
export function weekRange(date: LocalDate): { from: LocalDate; to: LocalDate } {
  const from = addDays(date, -weekdayIndex(date));
  return { from, to: addDays(from, 6) };
}

/** The month that holds the date, first to last day. */
export function monthRange(date: LocalDate): { from: LocalDate; to: LocalDate } {
  const from = `${fromUtc(toUtc(date)).slice(0, 8)}01`;
  return { from, to: addDays(addMonths(from, 1), -1) };
}

/** The same day in another month, or that month's last day when it is shorter. */
export function addMonths(date: LocalDate, months: number): LocalDate {
  const day = new Date(toUtc(date));
  const lastDay = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + months + 1, 0));
  lastDay.setUTCDate(Math.min(day.getUTCDate(), lastDay.getUTCDate()));
  return fromUtc(lastDay.getTime());
}

/** The time in Cairo, HH:mm, wherever the browser is. */
export function cairoTime(now = new Date()): LocalTime {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
}

/** Today's date in Cairo, wherever the browser is. */
export function cairoToday(now = new Date()): LocalDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}
