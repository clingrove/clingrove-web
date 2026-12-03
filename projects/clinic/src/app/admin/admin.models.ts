/** Admin API shapes (LLD-TA-01 §5.1–§5.3, §9.2), as tenant-admin sends and expects them. */

export type OrgStatus = 'ACTIVE' | 'SUSPENDED';
export type SubscriptionPlan = 'TRIAL' | 'BASIC' | 'STANDARD' | 'PREMIUM';
export type Locale = 'ar' | 'en';

/** A resource read with its ETag, to send back in If-Match. */
export interface Tagged<T> {
  value: T;
  etag: string;
}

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

/** One of the org's specialties (§5.2). */
export interface Specialty {
  id: string;
  catalogCode: string | null;
  nameAr: string;
  nameEn: string;
  active: boolean;
  version: number;
}

/** Enable from the catalog, or a custom specialty. */
export type CreateSpecialtyRequest = { catalogCode: string } | { nameAr: string; nameEn: string };

export interface RenameSpecialtyRequest {
  nameAr: string;
  nameEn: string;
}

export interface NamedRef {
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface CenterSpecialty {
  id: string;
  nameAr: string;
  nameEn: string;
  active: boolean;
}

/** A center of the organization (§5.3). */
export interface Center {
  id: string;
  nameAr: string;
  nameEn: string;
  mohLicenseNo: string;
  mohLicenseExpiry: string;
  licenseExpired: boolean;
  etaBranchCode: string | null;
  governorate: NamedRef;
  city: string;
  address: string;
  phone: string;
  specialties: CenterSpecialty[];
  active: boolean;
  version: number;
}

export interface CenterRequest {
  nameAr: string;
  nameEn: string;
  mohLicenseNo: string;
  mohLicenseExpiry: string;
  etaBranchCode: string | null;
  governorateCode: string;
  city: string;
  address: string;
  phone: string;
  specialtyIds: string[];
}

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface SpecialtyCatalogItem extends NamedRef {
  sortOrder: number;
}

export type GovernorateItem = NamedRef;
