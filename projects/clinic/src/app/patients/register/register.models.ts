import { PatientStatus } from '../patients.models';

/** Register patient API shapes (patient-service RegisterRequest, LLD-PAT-01 §4.5). */

export type Gender = 'MALE' | 'FEMALE';
export type IdentityKind = 'NATIONAL_ID' | 'PASSPORT' | 'MINOR_OWN_ID' | 'NO_ID_MINOR';
/** What the desk picks: a National ID becomes NATIONAL_ID or MINOR_OWN_ID by age. */
export type IdentityChoice = 'NATIONAL_ID' | 'PASSPORT' | 'NO_ID_MINOR';
export type MaritalStatus = 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED';
export type GuardianRelationship = 'FATHER' | 'MOTHER' | 'GRANDFATHER' | 'LEGAL_GUARDIAN' | 'OTHER';
export type GuardianIdType = 'NATIONAL_ID' | 'PASSPORT';
export type ConsentType = 'DATA_PROCESSING' | 'ID_IMAGE_STORAGE';

export const IDENTITY_CHOICES: readonly IdentityChoice[] = [
  'NATIONAL_ID',
  'PASSPORT',
  'NO_ID_MINOR',
];
export const MARITAL_STATUSES: readonly MaritalStatus[] = [
  'SINGLE',
  'MARRIED',
  'DIVORCED',
  'WIDOWED',
];
export const GUARDIAN_RELATIONSHIPS: readonly GuardianRelationship[] = [
  'FATHER',
  'MOTHER',
  'GRANDFATHER',
  'LEGAL_GUARDIAN',
  'OTHER',
];

/** Consent text versions shown (patient-service consent_text, version 1). */
export const CONSENT_TEXT_VERSION = 1;

export interface GuardianInput {
  relationship: GuardianRelationship;
  relationshipNote?: string;
  nameAr: string;
  nameEn?: string;
  mobile: string;
  idType: GuardianIdType;
  idNumber: string;
  idCountry?: string;
  dateOfBirth?: string;
  primary?: boolean;
}

export interface RegisterRequest {
  centerId: string;
  identity: { kind: IdentityKind; number?: string; cardExpiry?: string };
  nameAr: string;
  nameEn?: string;
  gender?: Gender;
  dateOfBirth?: string;
  nationality?: string;
  maritalStatus?: MaritalStatus;
  occupation?: string;
  mobile: string;
  address: { governorateCode: string; city?: string; address?: string };
  emergencyContacts: { name: string; relationship: string; mobile: string }[];
  coverages: {
    payerId: string;
    memberNo: string;
    policyNo?: string;
    planName?: string;
    validUntil?: string;
    primary?: boolean;
  }[];
  consents: { type: ConsentType; granted: boolean; textVersion: number }[];
  referralNote?: string;
  registeredVia: 'DESK_FORM' | 'DESK_SCAN';
  provisionalPatientId?: string;
  linkToExisting?: string;
  guardians: GuardianInput[];
  differentChild?: { reason: string };
}

/** 201 / 200 of POST /api/v1/patients. */
export interface RegistrationResult {
  patientId: string;
  mrn: string | null;
  status: PatientStatus;
  fromProvisional: boolean;
  linkedProvisionalPatientId: string | null;
}

/** Extra members of 409 patient.duplicate. */
export interface DuplicateProblem {
  existingPatientId: string;
  existingStatus: PatientStatus;
  existingMrn?: string;
}

/** A guardian as the API returns it (ID masked), e.g. GET /api/v1/patients/{id}/guardians. */
export interface GuardianView {
  guardianId: string;
  relationship: GuardianRelationship;
  relationshipNote: string | null;
  fullNameAr: string | null;
  fullNameEn: string | null;
  mobile: string | null;
  idType?: GuardianIdType | null;
  idMasked: string | null;
  primary: boolean;
  active: boolean;
  endedAt?: string | null;
}

export interface ExistingChild {
  patientId: string;
  status: PatientStatus;
  mrn: string | null;
  fullNameAr: string | null;
  fullNameEn: string | null;
  gender: Gender | null;
  dateOfBirth: string | null;
  guardians: GuardianView[];
}

/** Extra members of 409 patient.possible-same-child. */
export interface PossibleSameChildProblem {
  existingChildren: ExistingChild[];
}

/** What the patients page hands to the register page for a Provisional (memory only). */
export interface ProvisionalPrefill {
  id: string;
  nameAr: string | null;
  nameEn: string | null;
  mobile: string | null;
  centerId: string | null;
}
