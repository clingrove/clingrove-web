import { CenterConfig } from '../data/scheduler.models';
import {
  DayDraft,
  DraftError,
  SLOT_MINUTES,
  WeekErrors,
  checkWeek,
  draftError,
  toWeek,
  weekContent,
} from './week-hours';

/*
 * The edited form of a center's configuration and its checks, without any UI.
 */

export interface CenterDraft {
  /** null: nothing chosen, or a stored length that is not offered. */
  slotMinutes: number | null;
  /** Saturday first; null: hours not set. */
  days: DayDraft[] | null;
}

export interface CenterErrors extends WeekErrors {
  slot: DraftError | null;
}

export function toDraft(config: CenterConfig): CenterDraft {
  return {
    slotMinutes: SLOT_MINUTES.includes(config.defaultSlotMinutes)
      ? config.defaultSlotMinutes
      : null,
    days: config.days && toWeek(config.days),
  };
}

/** Same text, same content. */
export function contentOf({ slotMinutes, days }: CenterDraft): string {
  return JSON.stringify([slotMinutes, weekContent(days)]);
}

export function checkDraft(draft: CenterDraft): CenterErrors {
  const week = checkWeek(draft.days, 'noPeriod');
  const slot = draft.slotMinutes === null ? draftError('slotRequired') : null;
  return { ...week, slot, any: week.any || slot !== null };
}
