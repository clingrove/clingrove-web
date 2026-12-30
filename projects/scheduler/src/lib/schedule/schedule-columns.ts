import { Language } from '@clingrove/i18n';
import { localName } from '@clingrove/ui';

import { dateLabel } from '../configuration/closed-dates';
import { Schedule, ScheduleDoctor } from '../data/scheduler.models';
import { ColumnGroup } from './schedule.store';
import { specialtyColorIndex } from './specialty-colors';

/** A doctor's column, the same in the day and the week view. */
export interface ScheduleColumn {
  id: string;
  doctor: string;
  specialty: string;
  /** The color of the specialty, from specialtyColorIndex: the same whoever else is shown. */
  specialtyIndex: number;
  /** No longer at the center; shown while there are appointments to rebook. */
  inactive: boolean;
  /** The last column under a heading: a stronger line after it closes the block. */
  groupEnd: boolean;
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
  const specialtyOf = (id: string) => schedule.specialties.find((item) => item.id === id);

  const headings: ScheduleHeading[] = [];
  const doctors: ScheduleDoctor[] = [];
  const groupEnds = new Set<string>();
  for (const group of groups) {
    if (group.by === 'doctor') {
      doctors.push(...[group.doctor].filter(shown));
      continue;
    }
    const members = group.doctors.filter(shown);
    doctors.push(...members);
    if (members.length > 0) {
      groupEnds.add(members[members.length - 1].id);
    }
    if (members.length > 0) {
      headings.push({
        id: group.id,
        title:
          group.by === 'day'
            ? dateLabel(group.date, language)
            : localName(group.specialty, language),
        specialtyIndex: group.by === 'day' ? null : specialtyColorIndex(group.specialty),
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
      const specialty = specialtyOf(doctor.specialtyId);
      return {
        id: doctor.id,
        doctor: localName(doctor, language),
        specialty: specialty ? localName(specialty, language) : '',
        specialtyIndex: specialty ? specialtyColorIndex(specialty) : 0,
        inactive: !doctor.active,
        groupEnd: groupEnds.has(doctor.id),
      };
    }),
  };
}
