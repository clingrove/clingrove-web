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

/** The most slots one appointment may take. A length is always a number of slots, never minutes. */
export const MAX_APPOINTMENT_SLOTS = 4;

/** A kind of visit of the organization, with its usual length in slots (1 to 4). */
export interface AppointmentType {
  id: string;
  nameAr: string;
  nameEn: string;
  slots: number;
  /** false: kept for the appointments that have it, not offered for a new one. */
  active: boolean;
  version: number;
}

/** Body of POST appointment-types. */
export type NewAppointmentType = Omit<AppointmentType, 'id' | 'version'>;

export type PatientStatus = 'PROVISIONAL' | 'REGISTERED' | 'INACTIVE';

/** The schedule never holds a cancelled appointment; the details and the list may. */
export type AppointmentDetailsStatus = AppointmentStatus | 'CANCELLED';

export type CancelReason = 'PATIENT_REQUEST' | 'DOCTOR_UNAVAILABLE' | 'BOOKED_BY_MISTAKE' | 'OTHER';

export const CANCEL_REASONS: readonly CancelReason[] = [
  'PATIENT_REQUEST',
  'DOCTOR_UNAVAILABLE',
  'BOOKED_BY_MISTAKE',
  'OTHER',
];

/**
 * One appointment in full. Never sent to an Org Admin who is not the doctor; a doctor gets only
 * their own.
 */
export interface AppointmentDetails {
  id: string;
  centerId: string;
  doctorId: string;
  date: LocalDate;
  start: LocalTime;
  end: LocalTime;
  /** As booked: the type's length, or another the receptionist chose. */
  slots: number;
  typeId: string;
  patientId: string;
  patientNameAr: string;
  patientNameEn: string;
  patientStatus: PatientStatus;
  /** The last three digits; the full mobile is never sent. */
  mobileLast3: string;
  status: AppointmentDetailsStatus;
  walkIn: boolean;
  needsRebooking: boolean;
  /** Only when CANCELLED. */
  cancelReason?: CancelReason;
  /** Sent back as If-Match with every change. */
  version: number;
}

/** Body of POST appointments. */
export interface BookAppointment {
  centerId: string;
  doctorId: string;
  date: LocalDate;
  start: LocalTime;
  typeId: string;
  slots: number;
  patientId: string;
  walkIn: boolean;
}

/** Body of POST appointments/{id}/move: another time or doctor, the same type and length. */
export interface MoveAppointment {
  doctorId: string;
  date: LocalDate;
  start: LocalTime;
}

/** Body of PUT appointments/{id}. */
export interface EditAppointment extends MoveAppointment {
  typeId: string;
  slots: number;
}

/**
 * Body of POST appointments/list: a POST, so the patient's name or mobile never gets into a URL.
 * `from` to `to` is at most 31 days, both included.
 */
export interface AppointmentListQuery {
  centerId: string;
  from: LocalDate;
  to: LocalDate;
  /** Empty: every doctor the user may see. */
  doctorIds: string[];
  /** Empty: BOOKED and ARRIVED. A cancelled appointment comes only when CANCELLED is asked for. */
  statuses: AppointmentDetailsStatus[];
  needsRebooking?: boolean;
  /** Part of a name or a mobile; exactly one key. */
  patient?: AppointmentSearchRequest;
  /** 0-based. */
  page: number;
  size: number;
}

/** One page of appointments, soonest first. */
export interface AppointmentPage {
  items: AppointmentDetails[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
