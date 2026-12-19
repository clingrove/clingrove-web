/** Admin API shapes (LLD-TA-01 §5.1–§5.3, §9.2), as tenant-admin sends and expects them. */

/** Specialties and centers (§5.2, §5.3) are shared with the platform app. */
export type {
  Center,
  CenterRequest,
  CenterSpecialty,
  CreateSpecialtyRequest,
  GovernorateItem,
  NamedRef,
  Page,
  RenameSpecialtyRequest,
  Specialty,
  SpecialtyCatalogItem,
  Tagged,
} from '@clingrove/ui';

export type OrgStatus = 'ACTIVE' | 'SUSPENDED';
export type SubscriptionPlan = 'TRIAL' | 'BASIC' | 'STANDARD' | 'PREMIUM';
export type Locale = 'ar' | 'en';

export interface Representative {
  nameAr: string;
  nameEn: string;
  title: string | null;
  mobile: string;
  email: string | null;
}

/** The organization profile (§5.1). CR number, plan and status are read-only here. */
export interface OrganizationProfile {
  id: string;
  legalNameAr: string;
  legalNameEn: string;
  commercialRegistrationNo: string;
  taxRegistrationNo: string;
  etaActivityCode: string | null;
  facilityLicenseType: string | null;
  facilityLicenseNo: string | null;
  facilityLicenseExpiry: string | null;
  governorateCode: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  representative: Representative;
  subscriptionPlan: SubscriptionPlan;
  defaultLocale: Locale;
  status: OrgStatus;
  version: number;
}

export type OrganizationUpdate = Omit<
  OrganizationProfile,
  'id' | 'version' | 'commercialRegistrationNo' | 'subscriptionPlan' | 'status'
>;

/* Doctors (§5.4, §5.5, UC-7–UC-10). */

export type Gender = 'MALE' | 'FEMALE';
export type DoctorTitle = 'CONSULTANT' | 'SPECIALIST' | 'RESIDENT' | 'GENERAL_PRACTITIONER';
export type LoginStatus = 'PENDING' | 'INVITED' | 'FAILED' | 'DISABLED';

export const GENDERS: readonly Gender[] = ['MALE', 'FEMALE'];
export const DOCTOR_TITLES: readonly DoctorTitle[] = [
  'CONSULTANT',
  'SPECIALIST',
  'RESIDENT',
  'GENERAL_PRACTITIONER',
];

export interface DoctorRef {
  id: string;
  nameAr: string;
  nameEn: string;
  active: boolean;
}

/** A doctor as the API shows it: National ID masked (`2**********015`), never the birth date. */
export interface Doctor {
  id: string;
  userId: string;
  fullNameAr: string;
  fullNameEn: string;
  gender: Gender;
  title: DoctorTitle;
  specialty: DoctorRef;
  syndicateNo: string;
  syndicateCardExpiry: string;
  practiceLicenseNo: string | null;
  practiceLicenseExpiry: string | null;
  nationalIdMasked: string;
  email: string;
  mobile: string;
  centers: DoctorRef[];
  loginStatus: LoginStatus;
  active: boolean;
  version: number;
}

/**
 * Full National ID and date of birth, from the audited reveal only (UC-9). Kept in the
 * dialog's state while it is open; never stored, logged or put in a URL.
 */
export interface DoctorIdentity {
  doctorId: string;
  nationalId: string;
  dateOfBirth: string;
}

interface DoctorFields {
  fullNameAr: string;
  fullNameEn: string;
  gender: Gender;
  title: DoctorTitle;
  specialtyId: string;
  syndicateNo: string;
  syndicateCardExpiry: string;
  practiceLicenseNo: string | null;
  practiceLicenseExpiry: string | null;
  mobile: string;
}

export interface DoctorCreateRequest extends DoctorFields {
  email: string;
  nationalId: string;
  dateOfBirth: string;
  centerIds: string[];
}

/** The email and centers are not changed here; National ID and birth date only to change them. */
export interface DoctorUpdateRequest extends DoctorFields {
  nationalId?: string;
  dateOfBirth?: string;
}

/** At least one criterion; all given must match. Sent in the body, never the URL. */
export interface DoctorSearchRequest {
  name?: string;
  syndicateNo?: string;
  nationalId?: string;
}

export interface DoctorFilters {
  active?: boolean;
  specialtyId?: string;
  centerId?: string;
}

/* Staff: receptionists and their logins (LLD-PAT-03 §6, LLD-TA-01 §9.2). */

/** A receptionist in the list: never the email or the mobile. */
export interface StaffItem {
  id: string;
  fullNameAr: string;
  fullNameEn: string;
  centerIds: string[];
  active: boolean;
  loginStatus: LoginStatus;
}

/** One receptionist, with email (not editable) and mobile (E.164). */
export interface StaffDetail extends StaffItem {
  email: string;
  mobile: string;
  version: number;
}

export interface StaffCreateRequest {
  fullNameAr: string;
  fullNameEn: string;
  email: string;
  mobile: string;
  centerIds: string[];
}

/** Names and mobile; the email can't change. */
export interface StaffUpdateRequest {
  fullNameAr: string;
  fullNameEn: string;
  mobile: string;
}
