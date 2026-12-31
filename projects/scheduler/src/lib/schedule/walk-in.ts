import { busyPeriodsOf, nextFreeStart } from '../data/appointment-slots';
import { DoctorDay, DoctorDayState, LocalTime, Schedule } from '../data/scheduler.models';

/** Why a doctor cannot take a walk-in today: no free time is left, or the doctor's day is grey. */
export type WalkInReason = 'FULL' | Exclude<DoctorDayState, 'WORKING'>;

/** Today's next free start of a doctor, or the reason there is none. Never both. */
export type WalkInTime =
  { start: LocalTime; reason?: undefined } | { start?: undefined; reason: WalkInReason };

/** What the booking dialog needs to take a walk-in instead of a chosen slot. */
export interface WalkInData {
  centerId: string;
  /** Today's schedule of the center when the page shows it; null to have the dialog read it. */
  schedule: Schedule | null;
}

/**
 * The first start today with `slots` free slots in a row for that doctor's day: a walk-in takes it
 * and nothing else. There is no overbooking and no place without a time.
 */
export function walkInTime(day: DoctorDay | undefined, now: Date, slots: number): WalkInTime {
  if (!day) {
    return { reason: 'FULL' };
  }
  if (day.state !== 'WORKING') {
    return { reason: day.state };
  }
  const start = nextFreeStart(day, busyPeriodsOf(day), now, slots);
  return start ? { start } : { reason: 'FULL' };
}
