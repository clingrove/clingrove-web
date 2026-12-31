import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';

import { PatientStatus } from './scheduler.models';

/** Sent in a POST body only, never in a URL. Exactly one key; each may be a part. */
export type PatientLookupKey = { mobile: string } | { nameAr: string } | { nameEn: string };

/** A patient to book for: what the booking needs and no more. */
export interface LookupPatient {
  id: string;
  nameAr: string;
  nameEn: string;
  status: PatientStatus;
  /** The last three digits; the booking never needs the full mobile. */
  mobileLast3: string;
}

/** Body of POST /api/v1/patients/provisional: at least one of the names. */
export interface NewProvisionalPatient {
  nameAr?: string;
  nameEn?: string;
  mobile: string;
  centerId: string;
}

/**
 * Finding or adding the patient of a booking. Patients belong to patient-service, not to
 * scheduling-service, so the app that loads the routes provides this over its own patient client
 * (POST /api/v1/patients/search and /provisional), or the fake of @clingrove/scheduler/testing.
 */
export abstract class PatientLookup {
  /** By part of a name or a mobile, in the user's own centers. */
  abstract search(key: PatientLookupKey): Observable<LookupPatient[]>;
  abstract createProvisional(patient: NewProvisionalPatient): Observable<LookupPatient>;
}

/**
 * Opens the app's page that completes the registration of a provisional patient, by ID only: the
 * patient pages belong to the app. Optional: without it "Complete registration" is not offered.
 */
export const SCHEDULER_COMPLETE_REGISTRATION = new InjectionToken<(patientId: string) => void>(
  'SCHEDULER_COMPLETE_REGISTRATION',
);
