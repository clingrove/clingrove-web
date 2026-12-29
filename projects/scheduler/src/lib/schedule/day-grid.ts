import { Language } from '@clingrove/i18n';
import { localName } from '@clingrove/ui';

import { dateLabel } from '../configuration/closed-dates';
import { rangeText } from '../configuration/week-hours';
import { overlapOf, slotsOfDay, toMinutes, toTime } from '../data/schedule-time';
import {
  AppointmentStatus,
  DoctorDay,
  DoctorDayState,
  Period,
  Schedule,
  ScheduleDoctor,
} from '../data/scheduler.models';
import { ColumnGroup } from './schedule.store';

/*
 * The day view without any UI: columns, the shared time axis and the blocks placed on it by
 * minutes, so doctors with different slot lengths fit the same axis.
 */

/** Why a part of the day cannot be booked. */
export type GreyReason = Exclude<DoctorDayState, 'WORKING'> | 'OUTSIDE_HOURS' | 'BREAK';

interface BlockBase {
  id: string;
  /** Minutes since midnight. */
  start: number;
  end: number;
}

export interface GreyBlock extends BlockBase {
  kind: 'grey';
  reason: GreyReason;
  /** Where the reason is written: the first part that no appointment covers. */
  labelStart: number;
}

export interface FreeBlock extends BlockBase {
  kind: 'free';
  time: string;
}

/** A booked time whose patient the user may not see. */
export interface BusyBlock extends BlockBase {
  kind: 'busy';
  time: string;
}

export interface AppointmentBlock extends BlockBase {
  kind: 'appointment';
  time: string;
  patient: string;
  status: AppointmentStatus;
}

export type DayBlock = GreyBlock | FreeBlock | BusyBlock | AppointmentBlock;

export interface DayColumn {
  id: string;
  doctor: string;
  specialty: string;
  /** Position of the specialty in the center's list: its color stays when others are hidden. */
  specialtyIndex: number;
  state: DoctorDayState;
  hours: string[];
  slotMinutes: number;
  /** In time order. */
  blocks: DayBlock[];
}

/** A heading over neighbouring columns. */
export interface DayHeading {
  id: string;
  title: string;
  /** null for a date. */
  specialtyIndex: number | null;
  span: number;
}

export interface DayAxis {
  start: number;
  end: number;
  /** The start and every full hour; empty when no visible doctor has any time to show. */
  ticks: { minute: number; label: string }[];
}

export interface DayGrid {
  axis: DayAxis;
  /** Empty when grouped by doctor. */
  headings: DayHeading[];
  columns: DayColumn[];
}

/** Room for one line of text. */
const LINE_MINUTES = 10;
/** Height of the grid when there are no times at all: only the reasons are shown. */
const EMPTY_AXIS: DayAxis = { start: 0, end: 180, ticks: [] };

export function buildDayGrid(
  schedule: Schedule,
  groups: readonly ColumnGroup[],
  language: Language,
): DayGrid {
  const days = new Map(
    schedule.days
      .filter((day) => day.date === schedule.from)
      .map((day) => [day.doctorId, day] as const),
  );
  const shown = ({ id }: ScheduleDoctor) => days.has(id);
  const indexOf = (id: string) => schedule.specialties.findIndex((item) => item.id === id);

  const headings: DayHeading[] = [];
  const doctors: ScheduleDoctor[] = [];
  for (const group of groups) {
    if (group.by === 'doctor') {
      doctors.push(...[group.doctor].filter(shown));
      continue;
    }
    const members = group.doctors.filter(shown);
    doctors.push(...members);
    if (members.length > 0) {
      headings.push({
        id: group.id,
        title:
          group.by === 'day'
            ? dateLabel(group.date, language)
            : localName(group.specialty, language),
        specialtyIndex: group.by === 'day' ? null : indexOf(group.specialty.id),
        span: members.length,
      });
    }
  }
  if (groups[0]?.by === 'doctor') {
    const { compare } = new Intl.Collator(language);
    doctors.sort((a, b) => compare(localName(a, language), localName(b, language)));
  }

  const visibleDays = doctors.map((doctor) => days.get(doctor.id)!);
  const axis = axisOf(visibleDays);
  return {
    axis,
    headings,
    columns: doctors.map((doctor, i) => {
      const day = visibleDays[i];
      const specialtyIndex = indexOf(doctor.specialtyId);
      const specialty = schedule.specialties[specialtyIndex];
      return {
        id: doctor.id,
        doctor: localName(doctor, language),
        specialty: specialty ? localName(specialty, language) : '',
        specialtyIndex: Math.max(0, specialtyIndex),
        state: day.state,
        hours: sorted(day.periods).map(rangeText),
        slotMinutes: day.slotMinutes,
        blocks: blocksOf(day, axis, language),
      };
    }),
  };
}

/** From the earliest start to the latest end, appointments outside the hours included. */
function axisOf(days: readonly DoctorDay[]): DayAxis {
  const times = days.flatMap((day) => [...day.periods, ...bookedOf(day)]);
  if (times.length === 0) {
    return EMPTY_AXIS;
  }
  const start = Math.min(...times.map(({ from }) => toMinutes(from)));
  const end = Math.max(...times.map(({ to }) => toMinutes(to)));
  const minutes = [start];
  for (let hour = (Math.floor(start / 60) + 1) * 60; hour < end; hour += 60) {
    if (hour - start >= LINE_MINUTES) {
      minutes.push(hour);
    }
  }
  return { start, end, ticks: minutes.map((minute) => ({ minute, label: toTime(minute) })) };
}

function blocksOf(day: DoctorDay, axis: DayAxis, language: Language): DayBlock[] {
  const booked = bookedOf(day);
  const free = day.state === 'WORKING' ? slotsOfDay(day.periods, day.slotMinutes) : [];
  const blocks: DayBlock[] = [
    ...greyOf(day, axis).map(({ start, end, reason }): GreyBlock => ({
      kind: 'grey',
      id: `grey-${start}`,
      start,
      end,
      reason,
      labelStart: labelStart(start, end, booked),
    })),
    ...free
      // An appointment made with another slot length may cover parts of several slots.
      .filter((slot) => !booked.some((period) => overlapOf(slot, period)))
      .map((slot): FreeBlock => ({ kind: 'free', ...placed('free', slot) })),
    ...(day.appointments ?? []).map((item): AppointmentBlock => ({
      kind: 'appointment',
      ...placed('appointment', { from: item.start, to: item.end }),
      id: `appointment-${item.id}`,
      patient: localName({ nameAr: item.patientNameAr, nameEn: item.patientNameEn }, language),
      status: item.status,
    })),
    ...(day.appointments ? [] : (day.busyPeriods ?? [])).map((period): BusyBlock => ({
      kind: 'busy',
      ...placed('busy', period),
    })),
  ];
  // The sort is stable: at the same time a grey area comes first and an appointment lies over it.
  return blocks.sort((a, b) => a.start - b.start);
}

function greyOf(
  { state, periods }: DoctorDay,
  axis: DayAxis,
): { start: number; end: number; reason: GreyReason }[] {
  if (state !== 'WORKING') {
    return [{ start: axis.start, end: axis.end, reason: state }];
  }
  const areas: { start: number; end: number; reason: GreyReason }[] = [];
  let start = axis.start;
  let reason: GreyReason = 'OUTSIDE_HOURS';
  for (const period of sorted(periods)) {
    areas.push({ start, end: toMinutes(period.from), reason });
    start = toMinutes(period.to);
    reason = 'BREAK';
  }
  areas.push({ start, end: axis.end, reason: 'OUTSIDE_HOURS' });
  return areas.filter((area) => area.start < area.end);
}

function labelStart(start: number, end: number, booked: readonly Period[]): number {
  let from = start;
  for (const period of sorted(booked)) {
    if (toMinutes(period.from) - from >= LINE_MINUTES) {
      break;
    }
    from = Math.max(from, toMinutes(period.to));
  }
  return end - from >= LINE_MINUTES ? from : start;
}

function bookedOf(day: DoctorDay): Period[] {
  return (
    day.appointments?.map(({ start, end }) => ({ from: start, to: end })) ?? day.busyPeriods ?? []
  );
}

function placed(kind: string, period: Period) {
  const start = toMinutes(period.from);
  return { id: `${kind}-${start}`, start, end: toMinutes(period.to), time: rangeText(period) };
}

function sorted(periods: readonly Period[]): Period[] {
  return [...periods].sort((a, b) => toMinutes(a.from) - toMinutes(b.from));
}
