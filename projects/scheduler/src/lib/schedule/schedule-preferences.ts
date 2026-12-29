import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { SCHEDULE_VIEWS, ScheduleView } from './schedule-range';

export const GROUP_BY = ['specialty', 'doctor', 'day'] as const;
export type GroupBy = (typeof GROUP_BY)[number];

/** All of them, also ones added later; or the chosen IDs. */
export type Selection = readonly string[] | null;

/** What the browser remembers: choices and IDs only, never names or appointments. */
export interface SchedulePreferences {
  centerId: string;
  view: ScheduleView;
  groupBy: GroupBy;
  specialtyIds: Selection;
  doctorIds: Selection;
}

export const DEFAULT_PREFERENCES: SchedulePreferences = {
  centerId: '',
  view: 'week',
  groupBy: 'specialty',
  specialtyIds: null,
  doctorIds: null,
};

/** localStorage key of one user's preferences. */
export function preferencesKey(userId: string): string {
  return `clingrove.schedule.${userId}`;
}

/** The signed-in user's preferences in localStorage. Nothing is kept for an unknown user. */
@Injectable({ providedIn: 'root' })
export class SchedulePreferencesStorage {
  private readonly document = inject(DOCUMENT);

  /** The saved preferences; the default for each one that is missing or not valid. */
  read(userId: string | null): SchedulePreferences {
    const saved = this.parse(userId);
    return {
      centerId: typeof saved['centerId'] === 'string' ? saved['centerId'] : '',
      view: oneOf(SCHEDULE_VIEWS, saved['view']) ?? DEFAULT_PREFERENCES.view,
      groupBy: oneOf(GROUP_BY, saved['groupBy']) ?? DEFAULT_PREFERENCES.groupBy,
      specialtyIds: idsOf(saved['specialtyIds']),
      doctorIds: idsOf(saved['doctorIds']),
    };
  }

  write(userId: string | null, preferences: SchedulePreferences): void {
    if (userId === null) {
      return;
    }
    try {
      this.storage?.setItem(preferencesKey(userId), JSON.stringify(preferences));
    } catch {
      // Storage unavailable (private mode, quota): the choices only last as long as the page.
    }
  }

  private parse(userId: string | null): Record<string, unknown> {
    try {
      const text = userId === null ? null : this.storage?.getItem(preferencesKey(userId));
      const value: unknown = text ? JSON.parse(text) : null;
      return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  private get storage(): Storage | undefined {
    return this.document.defaultView?.localStorage;
  }
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown): T | undefined {
  return allowed.find((item) => item === value);
}

function idsOf(value: unknown): Selection {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : null;
}
