/** Platform API shapes (LLD-TA-01 §9.1), as tenant-admin sends and expects them. */

export type OrgStatus = 'ACTIVE' | 'SUSPENDED';
export type SubscriptionPlan = 'TRIAL' | 'BASIC' | 'STANDARD' | 'PREMIUM';
export type LoginStatus = 'PENDING' | 'INVITED' | 'FAILED' | 'DISABLED';
export type Gender = 'MALE' | 'FEMALE';
export type DoctorTitle = 'CONSULTANT' | 'SPECIALIST' | 'RESIDENT' | 'GENERAL_PRACTITIONER';
export type Locale = 'ar' | 'en';

export const ORG_STATUSES: readonly OrgStatus[] = ['ACTIVE', 'SUSPENDED'];
export const SUBSCRIPTION_PLANS: readonly SubscriptionPlan[] = [
  'TRIAL',
  'BASIC',
  'STANDARD',
  'PREMIUM',
];
export const GENDERS: readonly Gender[] = ['MALE', 'FEMALE'];
export const DOCTOR_TITLES: readonly DoctorTitle[] = [
  'CONSULTANT',
  'SPECIALIST',
  'RESIDENT',
  'GENERAL_PRACTITIONER',
];

/** Registry columns of one organization plus the Org Admin invite status. */
export interface OrganizationSummary {
  id: string;
  legalNameAr: string;
  legalNameEn: string;
  commercialRegistrationNo: string;
  governorateCode: string;
  subscriptionPlan: SubscriptionPlan;
  status: OrgStatus;
  createdAt: string;
  orgAdminLoginStatus: LoginStatus | null;
}

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface OrganizationQuery {
  status?: OrgStatus | null;
  q?: string | null;
  page: number;
  size: number;
}

export interface SpecialtyCatalogItem {
  code: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
}

export interface GovernorateItem {
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface CreateOrganizationRequest {
  organization: {
    legalNameAr: string;
    legalNameEn: string;
    commercialRegistrationNo: string;
    taxRegistrationNo: string;
    etaActivityCode?: string | null;
    facilityLicenseType?: string | null;
    facilityLicenseNo?: string | null;
    facilityLicenseExpiry?: string | null;
    governorateCode: string;
    city: string;
    address: string;
    phone: string;
    email: string;
    representative: {
      nameAr: string;
      nameEn: string;
      title?: string | null;
      mobile: string;
      email?: string | null;
    };
    subscriptionPlan: SubscriptionPlan;
    defaultLocale: Locale;
  };
  /** Catalog (`catalogCode`) or custom (`nameAr` + `nameEn`). */
  specialties: ({ catalogCode: string } | { nameAr: string; nameEn: string })[];
  centers: {
    ref: string;
    nameAr: string;
    nameEn: string;
    mohLicenseNo: string;
    mohLicenseExpiry: string;
    etaBranchCode?: string | null;
    governorateCode: string;
    city: string;
    address: string;
    phone: string;
    /** Catalog codes or custom English names. */
    specialties: string[];
  }[];
  orgAdmin: {
    fullNameAr: string;
    fullNameEn: string;
    email: string;
    mobile: string;
    doctor?: {
      gender: Gender;
      title: DoctorTitle;
      /** Catalog code or custom English name. */
      specialty: string;
      syndicateNo: string;
      syndicateCardExpiry: string;
      practiceLicenseNo?: string | null;
      practiceLicenseExpiry?: string | null;
      nationalId: string;
      dateOfBirth: string;
      /** Center refs. */
      centers: string[];
    } | null;
  };
}

export interface CreateOrganizationResponse {
  orgId: string;
}
