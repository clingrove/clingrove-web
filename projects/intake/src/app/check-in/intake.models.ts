/** Submission shapes (patient-service SubmissionRequest, LLD-PAT-02 §6). */
export type Gender = 'MALE' | 'FEMALE';
export type IdentityKind = 'NATIONAL_ID' | 'PASSPORT' | 'MINOR_OWN_ID' | 'NO_ID_MINOR';
/** What the form offers: a National ID becomes NATIONAL_ID or MINOR_OWN_ID by age. */
export type IdentityChoice = 'NATIONAL_ID' | 'PASSPORT' | 'NO_ID_MINOR';
export type MaritalStatus = 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED';
export type GuardianRelationship = 'FATHER' | 'MOTHER' | 'GRANDFATHER' | 'LEGAL_GUARDIAN' | 'OTHER';
export type GuardianIdType = 'NATIONAL_ID' | 'PASSPORT';

/** Who is registering (LLD-PAT-02 §2 B). */
export type Who = 'ME' | 'CHILDREN';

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

/** People per session (LLD-PAT-02 §3.5). */
export const MAX_PEOPLE = 6;

/** Version of the DATA_PROCESSING text shown (patient-service consent_text, version 1). */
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

export interface PersonInput {
  identity: { kind: IdentityKind; number?: string };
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
  coverages: { payerId: string; memberNo: string; primary: boolean }[];
  referralSourceId?: string;
  guardians: GuardianInput[];
}

export interface SubmissionRequest {
  patients: PersonInput[];
  consent: { granted: boolean; textVersion: number };
}
