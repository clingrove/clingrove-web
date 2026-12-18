/** Patient API shapes (LLD-PAT-01 §3.5, §4.5). */

export type PatientStatus = 'PROVISIONAL' | 'REGISTERED' | 'INACTIVE';

/** One search result (patient-service PatientSummary): IDs come masked. */
export interface PatientSummary {
  id: string;
  status: PatientStatus;
  fullNameAr: string | null;
  fullNameEn: string | null;
  gender: 'MALE' | 'FEMALE' | null;
  dateOfBirth: string | null;
  mobile: string | null;
  mrn: string | null;
  nationalIdMasked: string | null;
  passportMasked: string | null;
  passportCountry: string | null;
  registeredCenterId: string | null;
  provisionalExpiresAt: string | null;
}

/**
 * The search key of POST /api/v1/patients/search: at most one key (passport + nationality count
 * as one; dateOfBirth only with nameAr or nameEn). No key at all lists the patients of the
 * user's centers (LLD-PAT-01 §4.4). Patient data goes in the body, never the URL.
 */
export interface PatientSearchRequest {
  nationalId?: string;
  passportNumber?: string;
  nationality?: string;
  mrn?: string;
  mobile?: string;
  nameAr?: string;
  nameEn?: string;
  dateOfBirth?: string;
}

/** Paging of the search, in the body too (0-based page). */
export interface PatientPageRequest {
  page: number;
  size: number;
}

/** 200 of POST /api/v1/patients/search (LLD-PAT-01 §4.5). */
export interface PatientSearchResult {
  content: PatientSummary[];
  totalElements: number;
  totalPages: number;
}

/** Body of POST /api/v1/patients/provisional. */
export interface ProvisionalRequest {
  nameAr: string;
  nameEn?: string;
  mobile: string;
  centerId: string;
}

/** 201 of POST /api/v1/patients/provisional (patient-service ProvisionalView). */
export interface ProvisionalPatient {
  id: string;
  status: PatientStatus;
  fullNameAr: string;
  fullNameEn: string | null;
  mobile: string;
  centerId: string;
  provisionalExpiresAt: string | null;
  version: number;
}

/** Why a patient is Inactive (LLD-PAT-03 §3). */
export type InactiveReason =
  'EXPIRED_PROVISIONAL' | 'DECEASED' | 'PATIENT_REQUEST' | 'LINKED_TO_EXISTING';

/** Reasons the desk sets; the other two are set by the system. */
export type DeskInactiveReason = Extract<InactiveReason, 'DECEASED' | 'PATIENT_REQUEST'>;

export type RegisteredVia = 'DESK_FORM' | 'DESK_SCAN' | 'QR_FORM';

/** GET /api/v1/patients/{id} (patient-service PatientDetail): IDs come masked. */
export interface PatientDetail {
  id: string;
  status: PatientStatus;
  mrn: string | null;
  fullNameAr: string | null;
  fullNameEn: string | null;
  gender: 'MALE' | 'FEMALE' | null;
  dateOfBirth: string | null;
  nationalityCode: string | null;
  identityKind: string | null;
  nationalIdMasked: string | null;
  passportMasked: string | null;
  passportCountry: string | null;
  maritalStatus: string | null;
  occupation: string | null;
  mobile: string | null;
  address: { governorateCode: string | null; city: string | null; address: string | null } | null;
  referralSourceId: string | null;
  registeredCenterId: string | null;
  registeredVia: RegisteredVia | null;
  registeredAt: string | null;
  provisionalExpiresAt: string | null;
  inactiveReason: InactiveReason | null;
  inactiveAt: string | null;
  dateOfDeath: string | null;
  adultUpdateDue: boolean;
  version: number;
}

/**
 * GET /api/v1/patients/{id}/identity: the full IDs (audited). Kept in the page's memory only,
 * for a short time; never stored or cached.
 */
export interface PatientIdentity {
  patientId: string;
  mrn: string | null;
  nationalId: string | null;
  passportNumber: string | null;
  passportCountry: string | null;
  cardExpiry: string | null;
}

/** Body of POST /api/v1/patients/{id}/deactivate. */
export interface DeactivateRequest {
  reason: DeskInactiveReason;
  note: string;
  dateOfDeath?: string;
  confirmingDoctorId?: string;
}

/** 200 of deactivate / reactivate (patient-service PatientStatusView). */
export interface PatientStatusView {
  id: string;
  status: PatientStatus;
  inactiveReason: InactiveReason | null;
  inactiveAt: string | null;
  dateOfDeath: string | null;
  confirmingDoctorId: string | null;
  provisionalExpiresAt: string | null;
  version: number;
}

/**
 * One entry of GET /api/v1/patients/reference/payers: an active payer of the org (`code` is the
 * payer ID, as in the intake reference lists).
 */
export interface PayerOption {
  code: string;
  nameAr: string;
  nameEn: string;
}

export type PayerType = 'INSURANCE' | 'CORPORATE';

/** One entry of GET /api/v1/patients/{id}/coverages (patient-service CoverageView, LLD-PAT-03 §4). */
export interface CoverageView {
  id: string;
  payerId: string;
  payerType: PayerType;
  payerNameAr: string | null;
  payerNameEn: string | null;
  memberNo: string;
  policyNo: string | null;
  planName: string | null;
  validUntil: string | null;
  primary: boolean;
  active: boolean;
  version: number;
}

/** One entry of GET /api/v1/patients/reference/doctors: active doctors of the org. */
export interface DoctorOption {
  id: string;
  fullNameAr: string;
  fullNameEn: string | null;
}
