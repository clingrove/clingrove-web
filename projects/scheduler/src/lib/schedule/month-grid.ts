import { Language } from '@clingrove/i18n';
import { localName } from '@clingrove/ui';

import { dateLabel } from '../configuration/closed-dates';
import { addDays, datesBetween, weekRange } from '../data/schedule-time';
import { LocalDate, Schedule } from '../data/scheduler.models';
import { buildColumns } from './schedule-columns';
import { ColumnGroup } from './schedule.store';

/*
 * The month view without any UI: weeks from Saturday, counts only. The counts are the server's.
 */

/** Lines written in a day; the others are only counted. */
const DAY_LINES = 4;

/** The booked count of one specialty or doctor. */
export interface MonthLine {
  id: string;
  name: string;
  /** Position of the specialty in the center's list: its color stays when others are hidden. */
  specialtyIndex: number;
  booked: number;
}

export interface MonthDay {
  date: LocalDate;
  /** With weekday and year, for the label of the day. */
  label: string;
  number: string;
  today: boolean;
  closed: boolean;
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
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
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
    return {
      date,
      label: dateLabel(date, language),
      number: number.format(utc(date)),
      today: date === today,
      closed: closed.has(date),
      total: lines.reduce((sum, line) => sum + line.booked, 0),
      lines: lines.slice(0, DAY_LINES),
      more: Math.max(0, lines.length - DAY_LINES),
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
        specialtyIndex: Math.max(
          0,
          schedule.specialties.findIndex((item) => item.id === id),
        ),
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
