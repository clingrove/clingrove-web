import { Observable } from 'rxjs';

/**
 * Specialties and centers of one organization (LLD-TA-01 §5.2, §5.3), as tenant-admin sends
 * them to the Org Admin (`/api/v1/admin`) and to the platform (`/api/v1/platform/organizations/{orgId}`).
 */

/** A resource read with its ETag, to send back in If-Match. */
export interface Tagged<T> {
  value: T;
  etag: string;
}

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface NamedRef {
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface SpecialtyCatalogItem extends NamedRef {
  sortOrder: number;
}

export type GovernorateItem = NamedRef;

/** One of the org's specialties (§5.2). Never deleted: disabled and enabled. */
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

export interface CenterSpecialty {
  id: string;
  nameAr: string;
  nameEn: string;
  active: boolean;
}

/** A center of the organization (§5.3). Never deleted: deactivated and reactivated. */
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

/**
 * The specialties API the shared forms call. Writes skip the generic error toast: the forms
 * show the error themselves. `idempotencyKey` goes in Idempotency-Key where the API takes it.
 */
export interface SpecialtiesBackend {
  list(): Observable<Specialty[]>;
  get(specialtyId: string): Observable<Tagged<Specialty>>;
  create(body: CreateSpecialtyRequest, idempotencyKey: string): Observable<Specialty>;
  rename(
    specialtyId: string,
    body: RenameSpecialtyRequest,
    etag: string,
  ): Observable<Tagged<Specialty>>;
  disable(specialtyId: string): Observable<Specialty>;
  enable(specialtyId: string): Observable<Specialty>;
}

/** The centers API the shared forms call (see SpecialtiesBackend). */
export interface CentersBackend {
  list(page?: number, size?: number, active?: boolean): Observable<Page<Center>>;
  get(centerId: string): Observable<Tagged<Center>>;
  create(body: CenterRequest, idempotencyKey: string): Observable<Center>;
  update(centerId: string, body: CenterRequest, etag: string): Observable<Tagged<Center>>;
  deactivate(centerId: string): Observable<Center>;
  reactivate(centerId: string): Observable<Center>;
}

/**
 * What the center form calls. Without `create` the form only edits (the Org Admin, who no
 * longer creates centers, LLD-TA-01 §14.2).
 */
export type CenterFormBackend = Pick<CentersBackend, 'get' | 'update'> &
  Partial<Pick<CentersBackend, 'create'>>;

/** Global reference lists. */
export interface ReferenceBackend {
  specialtyCatalog(): Observable<SpecialtyCatalogItem[]>;
  governorates(): Observable<GovernorateItem[]>;
}
