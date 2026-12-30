import { Language } from '@clingrove/i18n';
import { localName } from '@clingrove/ui';

import { dateLabel } from '../configuration/closed-dates';
import { addDays, datesBetween, weekRange } from '../data/schedule-time';
import { LocalDate, Schedule } from '../data/scheduler.models';
import { buildColumns } from './schedule-columns';
import { ColumnGroup } from './schedule.store';
import { specialtyColorIndex } from './specialty-colors';

/*
 * The month view without any UI: weeks from Saturday, counts only. The counts are the server's.
 */

/** Lines written in a day; the others are only counted. One less beside the line of rebooking. */
const DAY_LINES = 4;

/** The booked count of one specialty or doctor. */
export interface MonthLine {
  id: string;
  name: string;
  /** The color of the specialty, from specialtyColorIndex: the same whoever else is shown. */
  specialtyIndex: number;
  booked: number;
}

export interface MonthDay {
  date: LocalDate;
  /** With weekday and year, for the label of the day. */
  label: string;
  number: string;
  today: boolean;
  /** Before today. */
  past: boolean;
  closed: boolean;
  /**
   * Appointments of the shown doctors that need rebooking. 0 also when the server sends no
   * appointments (a user who may not see names): it cannot be counted then.
   */
  rebooking: number;
  /** The plural form of that count in the language: one, two, few, many or other. */
  rebookingForm: string;
  /** Of all lines, also the ones not written. */
  total: number;
  lines: MonthLine[];
  /** Lines besides the written ones. */
  more: number;
}

export interface MonthWeek {
  /** Its Saturday, which may be in the month before. */
  id: LocalDate;
  /** Seven, Saturday first; null for a day of another month. */
  days: (MonthDay | null)[];
}

export interface MonthGrid {
  weekdays: string[];
  weeks: MonthWeek[];
}

/** Lines are specialties when grouped by specialty, otherwise doctors. */
export function buildMonthGrid(
  schedule: Schedule,
  groups: readonly ColumnGroup[],
  today: LocalDate,
  language: Language,
): MonthGrid {
  const sources = lineSources(schedule, groups, language);
  const booked = new Map(
    schedule.days.map((day) => [`${day.doctorId} ${day.date}`, day.bookedCount] as const),
  );
  // The center is closed for everyone, whichever doctors are selected.
  const closed = new Set(
    schedule.days.filter(({ state }) => state === 'CENTER_CLOSED').map(({ date }) => date),
  );
  // Follows the filters: only the doctors that have a line.
  const shown = new Set(sources.flatMap(({ doctorIds }) => doctorIds));
  const rebooking = new Map<LocalDate, number>();
  for (const day of schedule.days) {
    const count = shown.has(day.doctorId)
      ? (day.appointments ?? []).filter((item) => item.needsRebooking).length
      : 0;
    if (count > 0) {
      rebooking.set(day.date, (rebooking.get(day.date) ?? 0) + count);
    }
  }
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
  const plural = new Intl.PluralRules(locale);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const number = new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: 'UTC' });
  const utc = (date: LocalDate) => Date.parse(`${date}T00:00:00Z`);

  const dayOf = (date: LocalDate): MonthDay => {
    const lines = sources
      .map(({ doctorIds, ...line }) => ({
        ...line,
        booked: doctorIds.reduce((sum, id) => sum + (booked.get(`${id} ${date}`) ?? 0), 0),
      }))
      .filter((line) => line.booked > 0);
    const flagged = rebooking.get(date) ?? 0;
    // The line of rebooking is never the one left out.
    const room = flagged > 0 ? DAY_LINES - 1 : DAY_LINES;
    return {
      date,
      label: dateLabel(date, language),
      number: number.format(utc(date)),
      today: date === today,
      past: date < today,
      closed: closed.has(date),
      rebooking: flagged,
      rebookingForm: plural.select(flagged),
      total: lines.reduce((sum, line) => sum + line.booked, 0),
      lines: lines.slice(0, room),
      more: Math.max(0, lines.length - room),
    };
  };

  const { from, to } = schedule;
  const dates = datesBetween(weekRange(from).from, weekRange(to).to);
  const weeks: MonthWeek[] = [];
  for (let i = 0; i < dates.length; i += 7) {
    weeks.push({
      id: dates[i],
      days: dates.slice(i, i + 7).map((date) => (date < from || date > to ? null : dayOf(date))),
    });
  }
  const saturday = weekRange(from).from;
  return {
    weekdays: datesBetween(saturday, addDays(saturday, 6)).map((date) => weekday.format(utc(date))),
    weeks,
  };
}

function lineSources(
  schedule: Schedule,
  groups: readonly ColumnGroup[],
  language: Language,
): (Omit<MonthLine, 'booked'> & { doctorIds: string[] })[] {
  if (groups[0]?.by === 'specialty') {
    return groups
      .filter((group) => group.by === 'specialty')
      .map(({ id, specialty, doctors }) => ({
        id,
        name: localName(specialty, language),
        specialtyIndex: specialtyColorIndex(specialty),
        doctorIds: doctors.map((doctor) => doctor.id),
      }));
  }
  // The cells are the days already: by day, every group has the same doctors.
  const once = groups[0]?.by === 'day' ? groups.slice(0, 1) : groups;
  return buildColumns(schedule, once, language).columns.map(({ id, doctor, specialtyIndex }) => ({
    id,
    name: doctor,
    specialtyIndex,
    doctorIds: [id],
  }));
}
