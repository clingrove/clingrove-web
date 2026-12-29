import { Language } from '@clingrove/i18n';
import { localName } from '@clingrove/ui';

import { dateLabel } from '../configuration/closed-dates';
import { Schedule, ScheduleDoctor } from '../data/scheduler.models';
import { ColumnGroup } from './schedule.store';

/** A doctor's column, the same in the day and the week view. */
export interface ScheduleColumn {
  id: string;
  doctor: string;
  specialty: string;
  /** Position of the specialty in the center's list: its color stays when others are hidden. */
  specialtyIndex: number;
  /** No longer at the center; shown while there are appointments to rebook. */
  inactive: boolean;
}

/** A heading over neighbouring columns. */
export interface ScheduleHeading {
  id: string;
  title: string;
  /** null for a date. */
  specialtyIndex: number | null;
  span: number;
}

export interface ScheduleColumns {
  /** Empty when grouped by doctor. */
  headings: ScheduleHeading[];
  columns: ScheduleColumn[];
}

/** The doctors of the groups that the schedule has days for, in the order they are shown. */
export function buildColumns(
  schedule: Schedule,
  groups: readonly ColumnGroup[],
  language: Language,
): ScheduleColumns {
  const withDays = new Set(schedule.days.map(({ doctorId }) => doctorId));
  const shown = ({ id }: ScheduleDoctor) => withDays.has(id);
  const indexOf = (id: string) => schedule.specialties.findIndex((item) => item.id === id);

  const headings: ScheduleHeading[] = [];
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

  return {
    headings,
    columns: doctors.map((doctor) => {
      const specialtyIndex = indexOf(doctor.specialtyId);
      const specialty = schedule.specialties[specialtyIndex];
      return {
        id: doctor.id,
        doctor: localName(doctor, language),
        specialty: specialty ? localName(specialty, language) : '',
        specialtyIndex: Math.max(0, specialtyIndex),
        inactive: !doctor.active,
      };
    }),
  };
}
