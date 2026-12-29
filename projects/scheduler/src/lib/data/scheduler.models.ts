/** A calendar day in Cairo, YYYY-MM-DD. Never turned into a browser-local Date. */
export type LocalDate = string;

/** A Cairo wall-clock time, HH:mm. "24:00" is allowed only as the end of a period. */
export type LocalTime = string;

/** Part of one day, `to` excluded. Never crosses midnight; the latest `to` is "24:00". */
export interface Period {
  from: LocalTime;
  to: LocalTime;
}

/** Seven lists of periods, Saturday first; an empty list is a closed day / day off. */
export type WeekPeriods = Period[][];

export interface CenterConfig {
  centerId: string;
  defaultSlotMinutes: number;
  /** null: the center's hours are not set yet. */
  days: WeekPeriods | null;
  version: number;
}

export interface DoctorHours {
  doctorId: string;
  centerId: string;
  /** null: the center's default slot length. */
  slotMinutes: number | null;
  /** null: the doctor's hours at this center are not set yet. */
  days: WeekPeriods | null;
  version: number;
}

/** One date the center is closed on, besides its weekly closed days. */
export interface ClosedDate {
  centerId: string;
  date: LocalDate;
}

/** One day a doctor is away from one center. */
export interface Absence {
  doctorId: string;
  centerId: string;
  date: LocalDate;
}

export type DoctorDayState = 'WORKING' | 'OFF' | 'CENTER_CLOSED' | 'ABSENT' | 'HOURS_NOT_SET';

export type AppointmentStatus = 'BOOKED' | 'ARRIVED';

export interface ScheduleAppointment {
  id: string;
  start: LocalTime;
  end: LocalTime;
  patientNameAr: string;
  patientNameEn: string;
  status: AppointmentStatus;
  /** Booked, but the doctor is absent that day or no longer at the center. */
  needsRebooking: boolean;
}

export interface DoctorDay {
  doctorId: string;
  date: LocalDate;
  state: DoctorDayState;
  periods: Period[];
  slotMinutes: number;
  bookedCount: number;
  freeCount: number;
  /** Left out by the server when the user may not see patient names. */
  appointments?: ScheduleAppointment[];
  /** Booked times without names; only for an Org Admin. */
  busyPeriods?: Period[];
}

export interface ScheduleSpecialty {
  id: string;
  nameAr: string;
  nameEn: string;
  active: boolean;
}

export interface ScheduleDoctor {
  id: string;
  nameAr: string;
  nameEn: string;
  specialtyId: string;
  /** false: no longer at the center. */
  active: boolean;
  /** Only for an inactive doctor: appointments from today on, which keep the doctor on the page. */
  upcomingCount?: number;
}

export interface Schedule {
  centerId: string;
  from: LocalDate;
  to: LocalDate;
  specialties: ScheduleSpecialty[];
  doctors: ScheduleDoctor[];
  /** One item per doctor per date. */
  days: DoctorDay[];
}

/** Why an appointment needs rebooking: the doctor is absent, or no longer at the center. */
export type RebookingReason = 'ABSENT' | 'INACTIVE';

export interface RebookingAppointment extends ScheduleAppointment {
  centerId: string;
  doctorId: string;
  doctorNameAr: string;
  doctorNameEn: string;
  date: LocalDate;
  reason: RebookingReason;
}

/** The appointments of a center, from today on, that need rebooking. */
export interface Rebooking {
  count: number;
  /** Soonest first. Left out by the server when the user may not see patient names. */
  appointments?: RebookingAppointment[];
}

/** Sent in a POST body only. Exactly one key, as in the patient search; each may be a part. */
export type AppointmentSearchRequest = { mobile: string } | { nameAr: string } | { nameEn: string };

/** An upcoming appointment in one of the user's centers. */
export interface AppointmentSearchResult extends ScheduleAppointment {
  centerId: string;
  doctorId: string;
  /** With the names: the doctor may be of a center whose schedule is not loaded. */
  doctorNameAr: string;
  doctorNameEn: string;
  date: LocalDate;
  /** The last three digits; the full mobile is never sent. */
  mobileLast3: string;
}
