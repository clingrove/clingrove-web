import { overlapOf } from '../data/schedule-time';
import { DoctorHours, Period, WeekPeriods } from '../data/scheduler.models';
import {
  DayDraft,
  DraftError,
  PeriodErrors,
  SLOT_MINUTES,
  WeekErrors,
  checkWeek,
  draftError,
  rangeText,
  toWeek,
  weekContent,
} from './week-hours';

/*
 * The edited form of a doctor's hours at one center and its checks, without any UI.
 */

export interface DoctorDraft {
  /** 'default': the center's slot length; null: a stored length that is not offered. */
  slotMinutes: number | 'default' | null;
  /** Saturday first; null: hours not set. */
  days: DayDraft[] | null;
}

export interface DoctorErrors extends WeekErrors {
  slot: DraftError | null;
}

/** The same doctor's hours at another center. */
export interface OtherCenterHours {
  centerName: string;
  days: WeekPeriods | null;
}

export function toDoctorDraft({ slotMinutes, days }: DoctorHours): DoctorDraft {
  const offered = slotMinutes !== null && SLOT_MINUTES.includes(slotMinutes);
  return {
    slotMinutes: slotMinutes === null ? 'default' : offered ? slotMinutes : null,
    days: days && toWeek(days),
  };
}

/** The week as it counts: the doctor is off on the days the center is closed. */
export function withinCenter(
  days: readonly DayDraft[] | null,
  centerDays: WeekPeriods,
): DayDraft[] | null {
  return (
    days?.map((day, index) => (centerDays[index]?.length ? day : { ...day, open: false })) ?? null
  );
}

/** Same text, same content. */
export function doctorContentOf(draft: DoctorDraft, centerDays: WeekPeriods): string {
  return JSON.stringify([draft.slotMinutes, weekContent(withinCenter(draft.days, centerDays))]);
}

export function checkDoctorDraft(
  draft: DoctorDraft,
  centerDays: WeekPeriods,
  others: readonly OtherCenterHours[],
): DoctorErrors {
  const week = checkWeek(
    withinCenter(draft.days, centerDays),
    'noPeriodDoctor',
    (period, day) =>
      checkInsideCenter(period, centerDays[day]) ?? checkOtherCenters(period, day, others),
  );
  const slot = draft.slotMinutes === null ? draftError('slotRequired') : null;
  return { ...week, slot, any: week.any || slot !== null };
}

/** Inside one period of the center: a doctor cannot work through the center's break. */
function checkInsideCenter(period: Period, open: readonly Period[]): PeriodErrors | null {
  // HH:mm texts sort like the times they stand for.
  if (open.some(({ from, to }) => from <= period.from && period.to <= to)) {
    return null;
  }
  const shifts = open.filter((item) => overlapOf(item, period)).length;
  const error = draftError(shifts > 1 ? 'acrossBreak' : 'outsideCenter', {
    hours: open.map(rangeText).join(' · '),
  });
  const startsInside = open.some(({ from, to }) => from <= period.from && period.from < to);
  return startsInside ? { to: error } : { from: error };
}

function checkOtherCenters(
  period: Period,
  day: number,
  others: readonly OtherCenterHours[],
): PeriodErrors | null {
  for (const { centerName, days } of others) {
    const taken = days?.[day]?.find((item) => overlapOf(item, period));
    if (taken) {
      return {
        from: draftError('otherCenter', {
          // Isolated: the name may be in the other direction than the sentence.
          center: `\u{2068}${centerName}\u{2069}`,
          period: rangeText(taken),
        }),
      };
    }
  }
  return null;
}
