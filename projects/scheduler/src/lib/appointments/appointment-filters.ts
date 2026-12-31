import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { AppointmentDetailsStatus, LocalDate } from '../data/scheduler.models';

export const LIST_STATUSES: readonly AppointmentDetailsStatus[] = [
  'BOOKED',
  'ARRIVED',
  'CANCELLED',
];
export const DEFAULT_STATUSES: readonly AppointmentDetailsStatus[] = ['BOOKED', 'ARRIVED'];

/** The longest range the list is asked for, both dates included. */
export const MAX_RANGE_DAYS = 31;

/**
 * What the list is narrowed by, without the patient: IDs, dates and statuses only. The typed name
 * or mobile is never part of it, so it can never be saved with it.
 */
export interface AppointmentFilters {
  centerId: string;
  from: LocalDate;
  to: LocalDate;
  /** null: every doctor, also ones added later. */
  doctorIds: readonly string[] | null;
  statuses: readonly AppointmentDetailsStatus[];
  needsRebooking: boolean;
}

export type RangeProblem = 'required' | 'order' | 'tooLong';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Why the list cannot be asked for these dates; null when it can. */
export function rangeProblem(from: LocalDate, to: LocalDate): RangeProblem | null {
  if (!DATE.test(from) || !DATE.test(to)) {
    return 'required';
  }
  if (to < from) {
    return 'order';
  }
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  return days > MAX_RANGE_DAYS ? 'tooLong' : null;
}

export function defaultFilters(today: LocalDate): AppointmentFilters {
  return {
    centerId: '',
    from: today,
    to: today,
    doctorIds: null,
    statuses: DEFAULT_STATUSES,
    needsRebooking: false,
  };
}

/** sessionStorage key of one user's filters. */
export function filtersKey(userId: string): string {
  return `clingrove.appointments.${userId}`;
}

/**
 * The signed-in user's filters, for this browser session only. Nothing is kept for an unknown user,
 * and nothing about a patient is ever kept.
 */
@Injectable({ providedIn: 'root' })
export class AppointmentFiltersStorage {
  private readonly document = inject(DOCUMENT);

  /** The saved filters; the default for each one that is missing or not valid. */
  read(userId: string | null, today: LocalDate): AppointmentFilters {
    const saved = this.parse(userId);
    const defaults = defaultFilters(today);
    const from = saved['from'];
    const to = saved['to'];
    const dates =
      typeof from === 'string' && typeof to === 'string' && rangeProblem(from, to) === null;
    const statuses = Array.isArray(saved['statuses'])
      ? LIST_STATUSES.filter((status) => (saved['statuses'] as unknown[]).includes(status))
      : [];
    return {
      centerId: typeof saved['centerId'] === 'string' ? saved['centerId'] : '',
      from: dates ? (from as string) : defaults.from,
      to: dates ? (to as string) : defaults.to,
      doctorIds: Array.isArray(saved['doctorIds'])
        ? saved['doctorIds'].filter((id): id is string => typeof id === 'string')
        : null,
      statuses: statuses.length ? statuses : defaults.statuses,
      needsRebooking: saved['needsRebooking'] === true,
    };
  }

  write(userId: string | null, filters: AppointmentFilters): void {
    if (userId === null) {
      return;
    }
    // Field by field: whatever else the caller holds does not get in.
    const { centerId, from, to, doctorIds, statuses, needsRebooking } = filters;
    try {
      this.storage?.setItem(
        filtersKey(userId),
        JSON.stringify({ centerId, from, to, doctorIds, statuses, needsRebooking }),
      );
    } catch {
      // Storage unavailable (private mode, quota): the filters only last as long as the page.
    }
  }

  private parse(userId: string | null): Record<string, unknown> {
    try {
      const text = userId === null ? null : this.storage?.getItem(filtersKey(userId));
      const value: unknown = text ? JSON.parse(text) : null;
      return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  private get storage(): Storage | undefined {
    return this.document.defaultView?.sessionStorage;
  }
}
