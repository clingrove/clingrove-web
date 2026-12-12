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
 * Body of POST /api/v1/patients/search: exactly one key (passport + nationality count as one;
 * dateOfBirth only with nameAr). Patient data goes in the body, never the URL.
 */
export interface PatientSearchRequest {
  nationalId?: string;
  passportNumber?: string;
  nationality?: string;
  mrn?: string;
  mobile?: string;
  nameAr?: string;
  dateOfBirth?: string;
}

export interface PatientSearchResult {
  content: PatientSummary[];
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
