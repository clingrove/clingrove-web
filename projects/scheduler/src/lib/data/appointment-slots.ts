import { InjectionToken } from '@angular/core';

import { cairoTime, cairoToday, slotsOfPeriod, toMinutes, toTime } from './schedule-time';
import { LocalDate, LocalTime, MAX_APPOINTMENT_SLOTS, Period } from './scheduler.models';

/*
 * Pure slot helpers of a booking. An appointment takes 1 to 4 slots in a row inside one working
 * period, never across a break. Times are Cairo wall-clock text.
 */

/**
 * "Now" for the scheduling pages. Inject it instead of calling `new Date()`, so a test can set the
 * time; the helpers turn it into Cairo's date and time.
 */
export const SCHEDULER_CLOCK = new InjectionToken<() => Date>('SCHEDULER_CLOCK', {
  providedIn: 'root',
  factory: () => () => new Date(),
});

/** One doctor's day, as far as free slots go (a DoctorDay fits). */
export interface SlotDay {
  date: LocalDate;
  /** Working periods; empty when the doctor does not work. */
  periods: readonly Period[];
  slotMinutes: number;
}

/** The booked times of a DoctorDay, whichever of the two lists the server sent. */
export function busyPeriodsOf(day: {
  appointments?: readonly { start: LocalTime; end: LocalTime }[];
  busyPeriods?: readonly Period[];
}): Period[] {
  return [
    ...(day.appointments ?? []).map(({ start, end }) => ({ from: start, to: end })),
    ...(day.busyPeriods ?? []),
  ];
}

/** When an appointment of that many slots ends. */
export function endOfSlots(start: LocalTime, slots: number, slotMinutes: number): LocalTime {
  if (!Number.isInteger(slots) || slots < 1 || slots > MAX_APPOINTMENT_SLOTS) {
    throw new RangeError(`Not a number of slots: ${slots}`);
  }
  if (!Number.isInteger(slotMinutes) || slotMinutes <= 0) {
    throw new RangeError(`Not a slot length: ${slotMinutes}`);
  }
  const end = toMinutes(start) + slots * slotMinutes;
  if (end > 1440) {
    throw new RangeError(`${slots} slots from ${start} cross midnight`);
  }
  return toTime(end);
}

/**
 * How many slots in a row are free from `start`, up to `max`: they stay inside the period that
 * holds `start`, so never across a break, and stop at the first booked one. 0 when `start` is not
 * the start of a free slot.
 */
export function freeSlotsFrom(
  start: LocalTime,
  { periods, slotMinutes }: Pick<SlotDay, 'periods' | 'slotMinutes'>,
  busy: readonly Period[],
  max = MAX_APPOINTMENT_SLOTS,
): number {
  const from = toMinutes(start);
  const taken = busy.map((period) => [toMinutes(period.from), toMinutes(period.to)]);
  for (const period of periods) {
    const slots = slotsOfPeriod(period, slotMinutes).map((slot) => toMinutes(slot.from));
    const first = slots.indexOf(from);
    if (first < 0) {
      continue;
    }
    let count = 0;
    for (const slot of slots.slice(first, first + max)) {
      if (taken.some(([busyFrom, busyTo]) => slot < busyTo && busyFrom < slot + slotMinutes)) {
        break;
      }
      count++;
    }
    return count;
  }
  return 0;
}

/**
 * The first start today with `slots` free slots in a row, or null: for a walk-in. A slot that has
 * begun but not ended still counts, so a patient who arrives at 10:05 can get the free 10:00 slot.
 * Null on any other day than today in Cairo.
 */
export function nextFreeStart(
  day: SlotDay,
  busy: readonly Period[],
  now: Date,
  slots = 1,
): LocalTime | null {
  if (day.date !== cairoToday(now)) {
    return null;
  }
  const time = toMinutes(cairoTime(now));
  const starts = day.periods
    .flatMap((period) => slotsOfPeriod(period, day.slotMinutes))
    .filter((slot) => toMinutes(slot.to) > time)
    .map((slot) => slot.from)
    .sort((a, b) => toMinutes(a) - toMinutes(b));
  return starts.find((start) => freeSlotsFrom(start, day, busy, slots) >= slots) ?? null;
}

/** What stops an appointment from being longer. */
export type LengthLimit = 'BREAK' | 'BOOKED' | 'END_OF_HOURS';

/**
 * Why no more than freeSlotsFrom() slots fit from `start`: the next slot is booked, or the working
 * period ends there, before a break or for the day.
 */
export function lengthLimit(
  start: LocalTime,
  day: Pick<SlotDay, 'periods' | 'slotMinutes'>,
  busy: readonly Period[],
): LengthLimit {
  const from = toMinutes(start);
  const period = day.periods.find(
    (item) => toMinutes(item.from) <= from && from < toMinutes(item.to),
  );
  if (!period) {
    return 'END_OF_HOURS';
  }
  const end = toMinutes(period.to);
  const next = from + freeSlotsFrom(start, day, busy) * day.slotMinutes;
  if (next + day.slotMinutes <= end) {
    return 'BOOKED';
  }
  return day.periods.some((item) => toMinutes(item.from) >= end) ? 'BREAK' : 'END_OF_HOURS';
}
