import { Injectable, inject } from '@angular/core';
import {
  LookupPatient,
  NewProvisionalPatient,
  PatientLookup,
  PatientLookupKey,
} from '@clingrove/scheduler';
import { Observable, map } from 'rxjs';

import { PatientsApi } from '../patients/patients-api';
import { ProvisionalRequest } from '../patients/patients.models';

/** How many patients a booking's search shows; a longer list means the key was too short. */
const LOOKUP_SIZE = 20;

/**
 * The scheduler's patient lookup over this app's patient client: the same POST
 * /api/v1/patients/search and /provisional as the patient pages, with the key in the body only.
 * The scheduler gets the last three digits of a mobile, never the whole number.
 */
@Injectable({ providedIn: 'root' })
export class PatientsApiLookup extends PatientLookup {
  private readonly api = inject(PatientsApi);

  override search(key: PatientLookupKey): Observable<LookupPatient[]> {
    return this.api
      .search(key, { page: 0, size: LOOKUP_SIZE })
      .pipe(
        map((result) =>
          result.content.map((patient) =>
            toLookupPatient(
              patient.id,
              patient.status,
              patient.fullNameAr,
              patient.fullNameEn,
              patient.mobile,
            ),
          ),
        ),
      );
  }

  override createProvisional(patient: NewProvisionalPatient): Observable<LookupPatient> {
    // The draft scheduling contract lets the Arabic name be left out; the client's type does not yet.
    return this.api
      .createProvisional(patient as ProvisionalRequest)
      .pipe(
        map((created) =>
          toLookupPatient(
            created.id,
            created.status,
            created.fullNameAr,
            created.fullNameEn,
            created.mobile,
          ),
        ),
      );
  }
}

function toLookupPatient(
  id: string,
  status: LookupPatient['status'],
  nameAr: string | null,
  nameEn: string | null,
  mobile: string | null,
): LookupPatient {
  return {
    id,
    status,
    nameAr: nameAr ?? '',
    nameEn: nameEn ?? '',
    mobileLast3: (mobile ?? '').slice(-3),
  };
}
