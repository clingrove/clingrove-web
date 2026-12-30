import {
  LookupPatient,
  NewProvisionalPatient,
  PatientLookup,
  PatientLookupKey,
} from '@clingrove/scheduler';
import { Observable, defer, map, timer } from 'rxjs';

import { FakePatient, FakePatients, toLookupPatient } from './fake-data';
import { forbidden, invalid } from './fake-problems';
import { FakeViewer } from './fake-scheduler-api';

export interface FakePatientLookupOptions {
  /** The same instance as the FakeSchedulerApi's. */
  patients: FakePatients;
  /** Read on every call, so a change of user is seen. */
  viewer: () => FakeViewer;
  delayMs?: number;
}

const KEYS = ['mobile', 'nameAr', 'nameEn'] as const;
const MOBILE = /^01\d{9}$/;

/**
 * The patient search and the provisional patient of patient-service, in memory: for a
 * receptionist or a doctor to search, for a receptionist in their own centers to add.
 */
export class FakePatientLookup extends PatientLookup {
  constructor(private readonly options: FakePatientLookupOptions) {
    super();
  }

  override search(key: PatientLookupKey): Observable<LookupPatient[]> {
    return this.answer(() => {
      const { roles } = this.options.viewer();
      if (!roles.includes('RECEPTIONIST') && !roles.includes('DOCTOR')) {
        throw forbidden();
      }
      const sent = KEYS.filter((name) => name in key);
      const value = (key as Record<string, unknown>)[sent[0]];
      if (sent.length !== 1 || Object.keys(key).length !== 1 || typeof value !== 'string') {
        throw invalid('key', 'patient.search-one-key');
      }
      const part = value.trim().toLowerCase();
      return this.options.patients
        .all()
        .filter((patient) => part !== '' && patient[sent[0]].toLowerCase().includes(part))
        .map(toLookupPatient);
    });
  }

  override createProvisional(patient: NewProvisionalPatient): Observable<LookupPatient> {
    return this.answer(() => {
      const { roles, centerIds } = this.options.viewer();
      if (!roles.includes('RECEPTIONIST')) {
        throw forbidden();
      }
      if (centerIds && !centerIds.includes(patient.centerId)) {
        throw invalid('centerId', 'patient.center-forbidden');
      }
      const nameAr = patient.nameAr?.trim() ?? '';
      const nameEn = patient.nameEn?.trim() ?? '';
      if (!nameAr && !nameEn) {
        throw invalid('nameAr', 'patient.validation');
      }
      if (!MOBILE.test(patient.mobile)) {
        throw invalid('mobile', 'patient.mobile-invalid');
      }
      const added: Omit<FakePatient, 'id'> = {
        nameAr,
        nameEn,
        mobile: patient.mobile,
        status: 'PROVISIONAL',
      };
      return toLookupPatient(this.options.patients.add(added));
    });
  }

  private answer<T>(work: () => T): Observable<T> {
    return defer(() => timer(this.options.delayMs ?? 300).pipe(map(() => structuredClone(work()))));
  }
}
