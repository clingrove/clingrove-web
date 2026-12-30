import { Language } from '@clingrove/i18n';
import { localName } from '@clingrove/ui';

import { dateLabel } from '../configuration/closed-dates';
import { rangeText } from '../configuration/week-hours';
import { datesBetween, toMinutes, weekdayIndex } from '../data/schedule-time';
import {
  DoctorDay,
  DoctorDayState,
  LocalDate,
  Schedule,
  WeekPeriods,
} from '../data/scheduler.models';
import { ScheduleColumns, buildColumns } from './schedule-columns';
import { ColumnGroup } from './schedule.store';

/*
 * The week view without any UI: a row per day, a cell per doctor. The counts are the server's.
 */

/** Appointments written in a cell; the others are only counted. */
const CELL_APPOINTMENTS = 2;

export interface WeekCell {
  doctorId: string;
  /** Why the day is grey; null for a working day. */
  reason: Exclude<DoctorDayState, 'WORKING'> | 'INACTIVE' | null;
  booked: number;
  /** null when it says nothing: a past or a grey day. */
  free: number | null;
  /** The first ones by time; empty when the user may not see names. */
  appointments: { id: string; time: string; patient: string; needsRebooking: boolean }[];
  /** Appointments besides the written ones. */
  more: number;
}

export interface WeekRow {
  date: LocalDate;
  /** With weekday and year, for the label of a cell. */
  label: string;
  weekday: string;
  dayMonth: string;
  today: boolean;
  /** Before today: nothing can be booked in it any more. */
  past: boolean;
  /** One per column; null when the server sent nothing for the doctor on this date. */
  cells: (WeekCell | null)[];
}

export interface WeekGrid extends ScheduleColumns {
  rows: WeekRow[];
}

/** `centerDays` are the center's weekly hours; null shows every day. */
export function buildWeekGrid(
  schedule: Schedule,
  groups: readonly ColumnGroup[],
  centerDays: WeekPeriods | null,
  today: LocalDate,
  language: Language,
): WeekGrid {
  // The rows are the days already: by day there is one set of columns, without a heading.
  const byDay = groups[0]?.by === 'day';
  const { headings, columns } = buildColumns(
    schedule,
    byDay ? groups.slice(0, 1) : groups,
    language,
  );
  const days = new Map(schedule.days.map((day) => [`${day.doctorId} ${day.date}`, day] as const));
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  const dayMonth = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

  const rows = datesBetween(schedule.from, schedule.to)
    .map((date): WeekRow => {
      const utc = Date.parse(`${date}T00:00:00Z`);
      return {
        date,
        label: dateLabel(date, language),
        weekday: weekday.format(utc),
        dayMonth: dayMonth.format(utc),
        today: date === today,
        past: date < today,
        cells: columns.map(({ id, inactive }) => {
          const day = days.get(`${id} ${date}`);
          return day ? cellOf(day, date < today, inactive, language) : null;
        }),
      };
    })
    .filter(
      ({ date, cells }) =>
        centerDays?.[weekdayIndex(date)]?.length !== 0 || cells.some((cell) => cell?.booked),
    );
  return { headings: byDay ? [] : headings, columns, rows };
}

function cellOf(day: DoctorDay, past: boolean, inactive: boolean, language: Language): WeekCell {
  const state = inactive ? 'INACTIVE' : day.state;
  const appointments = [...(day.appointments ?? [])]
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
    .slice(0, CELL_APPOINTMENTS)
    .map((item) => ({
      id: item.id,
      time: rangeText({ from: item.start, to: item.end }),
      patient: localName({ nameAr: item.patientNameAr, nameEn: item.patientNameEn }, language),
      needsRebooking: item.needsRebooking,
    }));
  return {
    doctorId: day.doctorId,
    reason: state === 'WORKING' ? null : state,
    booked: day.bookedCount,
    free: past || state !== 'WORKING' ? null : day.freeCount,
    appointments,
    // Without names there is nothing to add to the count.
    more: appointments.length > 0 ? Math.max(0, day.bookedCount - appointments.length) : 0,
  };
}
