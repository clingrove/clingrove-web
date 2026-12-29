import {
  AppointmentStatus,
  CenterConfig,
  DoctorHours,
  LocalDate,
  Period,
  ScheduleDoctor,
  ScheduleSpecialty,
  WeekPeriods,
  addDays,
  slotsOfDay,
  weekdayIndex,
} from '@clingrove/scheduler';

/*
 * Made-up data, relative to today. Every name is invented and the mobiles use 019, a prefix no
 * Egyptian operator has. scripts/check-bundle.mjs looks for texts of this file in production builds.
 */

/** A center whose hours are not set. Any other center id gets the full example data. */
export const FAKE_EMPTY_CENTER = 'fake-center-empty';

/** The doctor a signed-in DOCTOR is taken for. */
export const FAKE_OWN_DOCTOR = 'sara';

export interface FakeAppointment {
  id: string;
  doctorId: string;
  date: LocalDate;
  start: string;
  end: string;
  patientNameAr: string;
  patientNameEn: string;
  mobile: string;
  status: AppointmentStatus;
}

/** One day a doctor is away from the center. */
export interface FakeAbsence {
  doctorId: string;
  date: LocalDate;
}

export interface FakeCenter {
  config: CenterConfig;
  closedDates: LocalDate[];
  hours: DoctorHours[];
  absences: FakeAbsence[];
  appointments: FakeAppointment[];
}

export const FAKE_SPECIALTIES: readonly ScheduleSpecialty[] = [
  { id: 'cardiology', nameAr: 'أمراض القلب', nameEn: 'Cardiology', active: true },
  { id: 'pediatrics', nameAr: 'طب الأطفال', nameEn: 'Pediatrics', active: true },
  { id: 'dermatology', nameAr: 'الأمراض الجلدية', nameEn: 'Dermatology', active: false },
];

export const FAKE_DOCTORS: readonly ScheduleDoctor[] = [
  doctor('sara', 'سارة نبيل', 'Sara Nabil', 'cardiology'),
  doctor('karim', 'كريم فؤاد', 'Karim Fouad', 'pediatrics'),
  doctor('laila', 'ليلى حسن', 'Laila Hassan', 'pediatrics'),
  doctor('hany', 'هاني سمير', 'Hany Samir', 'cardiology'),
  doctor('mona', 'منى رفعت', 'Mona Refaat', 'pediatrics'),
  doctor('tamer', 'تامر زكي', 'Tamer Zaki', 'dermatology', false),
];

const PATIENTS: readonly (readonly [ar: string, en: string])[] = [
  ['عمر خالد', 'Omar Khaled'],
  ['نور شريف', 'Nour Sherif'],
  ['ياسمين طارق', 'Yasmine Tarek'],
  ['زياد منصور', 'Ziad Mansour'],
  ['فريدة عصام', 'Farida Essam'],
  ['مالك حاتم', 'Malek Hatem'],
  ['جنى وائل', 'Jana Wael'],
];

/** Sunday to Thursday, Saturday and Friday set apart. */
function week(saturday: Period[], sundayToThursday: Period[], friday: Period[] = []): WeekPeriods {
  return [saturday, ...Array.from({ length: 5 }, () => [...sundayToThursday]), friday];
}

const MORNING: Period = { from: '10:00', to: '14:00' };
const EVENING: Period = { from: '18:00', to: '21:00' };

const CENTER_DAYS = week([{ from: '09:00', to: '24:00' }], [{ from: '09:00', to: '24:00' }]);

/** Split shifts, off on Monday. */
const SARA_DAYS = week([MORNING, EVENING], [MORNING, EVENING]);
SARA_DAYS[2] = [];
/** 20 minutes are left over in the morning; the evening ends at midnight. */
const KARIM_DAYS = week(
  [{ from: '09:00', to: '13:20' }],
  [
    { from: '09:00', to: '13:20' },
    { from: '22:00', to: '24:00' },
  ],
);
const LAILA_DAYS = week([{ from: '09:00', to: '11:00' }], [{ from: '09:00', to: '11:00' }]);
const HANY_DAYS = week([MORNING], [MORNING]);
const TAMER_DAYS = week([], [EVENING]);

export function fakeCenter(centerId: string, today: LocalDate): FakeCenter {
  const empty = centerId === FAKE_EMPTY_CENTER;
  const hours = (doctorId: string, slotMinutes: number | null, days: WeekPeriods | null) => ({
    doctorId,
    centerId,
    slotMinutes: empty ? null : slotMinutes,
    days: empty ? null : days,
    version: empty || !days ? 0 : 1,
  });
  return {
    config: {
      centerId,
      defaultSlotMinutes: 30,
      days: empty ? null : CENTER_DAYS,
      version: empty ? 0 : 1,
    },
    closedDates: empty ? [] : [workday(CENTER_DAYS, today, 5)],
    hours: [
      hours('sara', 30, SARA_DAYS),
      hours('karim', null, KARIM_DAYS),
      hours('laila', 20, LAILA_DAYS),
      hours('hany', 30, HANY_DAYS),
      hours('mona', null, null),
      hours('tamer', 30, TAMER_DAYS),
    ],
    absences: empty
      ? []
      : [1, 2].map((n) => ({ doctorId: 'hany', date: workday(HANY_DAYS, today, n) })),
    appointments: empty ? [] : appointments(today),
  };
}

function appointments(today: LocalDate): FakeAppointment[] {
  const list: FakeAppointment[] = [];
  const book = (
    doctorId: string,
    date: LocalDate,
    slot: Period,
    status: AppointmentStatus = 'BOOKED',
  ) => {
    const number = list.length + 1;
    const [patientNameAr, patientNameEn] = PATIENTS[list.length % PATIENTS.length];
    list.push({
      id: `a${number}`,
      doctorId,
      date,
      start: slot.from,
      end: slot.to,
      patientNameAr,
      patientNameEn,
      mobile: `01900000${String(100 + number)}`,
      status,
    });
  };

  // One booked slot, then a day with both shifts used.
  book('sara', workday(SARA_DAYS, today, 0), { from: '10:00', to: '10:30' });
  book('sara', workday(SARA_DAYS, today, 1), { from: '13:30', to: '14:00' });
  book('sara', workday(SARA_DAYS, today, 1), { from: '18:00', to: '18:30' });

  // A past day, arrived; today (or the next open day) with the last slot before midnight.
  const next = workday(KARIM_DAYS, today, 0);
  book('karim', workday(KARIM_DAYS, today, -1), { from: '09:00', to: '09:30' }, 'ARRIVED');
  book('karim', next, { from: '09:00', to: '09:30' }, next === today ? 'ARRIVED' : 'BOOKED');
  book('karim', weekdayWithEvening(today), { from: '23:30', to: '24:00' });

  // Fully booked.
  for (const slot of slotsOfDay([{ from: '09:00', to: '11:00' }], 20)) {
    book('laila', workday(LAILA_DAYS, today, 0), slot);
  }

  // Booked before the absence was entered: needs rebooking.
  book('hany', workday(HANY_DAYS, today, 1), { from: '11:00', to: '11:30' });
  // Booked before the doctor left the center: needs rebooking too.
  book('tamer', workday(TAMER_DAYS, today, 1), { from: '18:00', to: '18:30' });
  return list;
}

function weekdayWithEvening(today: LocalDate): LocalDate {
  return workday(
    KARIM_DAYS.map((day) => day.slice(1)),
    today,
    0,
  );
}

/** The nth day with hours: 0 is today or the first one after it, -1 the last one before today. */
function workday(days: WeekPeriods, today: LocalDate, n: number): LocalDate {
  const step = n < 0 ? -1 : 1;
  let left = n < 0 ? -n - 1 : n;
  let date = n < 0 ? addDays(today, -1) : today;
  while (days[weekdayIndex(date)].length === 0 || left-- > 0) {
    date = addDays(date, step);
  }
  return date;
}

function doctor(
  id: string,
  nameAr: string,
  nameEn: string,
  specialtyId: string,
  active = true,
): ScheduleDoctor {
  return { id, nameAr, nameEn, specialtyId, active };
}
