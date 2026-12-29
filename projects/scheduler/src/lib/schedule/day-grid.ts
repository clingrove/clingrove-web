import { Language } from '@clingrove/i18n';
import { localName } from '@clingrove/ui';

import { rangeText } from '../configuration/week-hours';
import { overlapOf, slotsOfDay, toMinutes, toTime } from '../data/schedule-time';
import {
  AppointmentStatus,
  DoctorDay,
  DoctorDayState,
  Period,
  Schedule,
} from '../data/scheduler.models';
import { ScheduleColumn, ScheduleHeading, buildColumns } from './schedule-columns';
import { ColumnGroup } from './schedule.store';

/*
 * The day view without any UI: columns, the shared time axis and the blocks placed on it by
 * minutes, so doctors with different slot lengths fit the same axis.
 */

/** Why a part of the day cannot be booked. */
export type GreyReason = Exclude<ShownState, 'WORKING'> | 'OUTSIDE_HOURS' | 'BREAK';

/** INACTIVE: the doctor is no longer at the center, whatever the hours say. */
type ShownState = DoctorDayState | 'INACTIVE';

type ShownDay = Omit<DoctorDay, 'state'> & { state: ShownState };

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
  appointmentId: string;
  time: string;
  patient: string;
  status: AppointmentStatus;
  needsRebooking: boolean;
}

export type DayBlock = GreyBlock | FreeBlock | BusyBlock | AppointmentBlock;

export interface DayColumn extends ScheduleColumn {
  state: ShownState;
  hours: string[];
  slotMinutes: number;
  /** What can be done about an absence: nothing on a day without working hours. */
  absence: 'mark' | 'remove' | null;
  /** The appointments that an absence marks as needing rebooking. */
  affected: number;
  /** In time order. */
  blocks: DayBlock[];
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
  headings: ScheduleHeading[];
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
  const shownDays = schedule.days.filter((day) => day.date === schedule.from);
  const days = new Map(shownDays.map((day) => [day.doctorId, day] as const));
  const { headings, columns } = buildColumns({ ...schedule, days: shownDays }, groups, language);
  const visibleDays = columns.map(({ id, inactive }): ShownDay => {
    const day = days.get(id)!;
    return inactive ? { ...day, state: 'INACTIVE', periods: [] } : day;
  });
  const axis = axisOf(visibleDays);
  return {
    axis,
    headings,
    columns: columns.map((column, i) => {
      const day = visibleDays[i];
      const booked = day.appointments?.filter(({ status }) => status === 'BOOKED');
      return {
        ...column,
        state: day.state,
        hours: sorted(day.periods).map(rangeText),
        slotMinutes: day.slotMinutes,
        absence: day.state === 'WORKING' ? 'mark' : day.state === 'ABSENT' ? 'remove' : null,
        affected: booked?.length ?? day.bookedCount,
        blocks: blocksOf(day, axis, language),
      };
    }),
  };
}

/** From the earliest start to the latest end, appointments outside the hours included. */
function axisOf(days: readonly ShownDay[]): DayAxis {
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

function blocksOf(day: ShownDay, axis: DayAxis, language: Language): DayBlock[] {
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
      appointmentId: item.id,
      patient: localName({ nameAr: item.patientNameAr, nameEn: item.patientNameEn }, language),
      status: item.status,
      needsRebooking: item.needsRebooking,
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
  { state, periods }: ShownDay,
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

function bookedOf(day: ShownDay): Period[] {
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
