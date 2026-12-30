import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { APPOINTMENT_ERRORS, LookupPatient, STALE_VERSION_CODE } from '@clingrove/scheduler';

import ar from '../../../public/assets/i18n/ar.json';
import en from '../../../public/assets/i18n/en.json';
import { PatientsApiLookup } from './patients-api-lookup';

describe('PatientsApiLookup', () => {
  let lookup: PatientsApiLookup;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    lookup = TestBed.inject(PatientsApiLookup);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('searches with one key in the body and keeps only what a booking needs', () => {
    let found: LookupPatient[] = [];
    lookup.search({ mobile: '0100' }).subscribe((result) => (found = result));
    const call = http.expectOne('/api/v1/patients/search');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual({ mobile: '0100', page: 0, size: 20 });
    call.flush({
      content: [
        {
          id: 'p1',
          status: 'REGISTERED',
          fullNameAr: 'مريض',
          fullNameEn: null,
          mobile: '01001234567',
          mrn: '0000123-0',
          nationalIdMasked: '***',
        },
      ],
      totalElements: 1,
      totalPages: 1,
    });
    expect(found).toEqual([
      { id: 'p1', status: 'REGISTERED', nameAr: 'مريض', nameEn: '', mobileLast3: '567' },
    ]);
  });

  it('creates a provisional patient', () => {
    let created: LookupPatient | undefined;
    const patient = { nameEn: 'Patient', mobile: '01001234567', centerId: 'c1' };
    lookup.createProvisional(patient).subscribe((result) => (created = result));
    const call = http.expectOne('/api/v1/patients/provisional');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual(patient);
    call.flush({
      id: 'p2',
      status: 'PROVISIONAL',
      fullNameAr: '',
      fullNameEn: 'Patient',
      mobile: '01001234567',
      centerId: 'c1',
      provisionalExpiresAt: null,
      version: 0,
    });
    expect(created).toEqual({
      id: 'p2',
      status: 'PROVISIONAL',
      nameAr: '',
      nameEn: 'Patient',
      mobileLast3: '567',
    });
  });
});

describe('appointment errors', () => {
  it('each has an Arabic and an English message', () => {
    const textOf = (texts: object, code: string) =>
      code.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown>)?.[key], {
        ...texts,
      });
    for (const code of [...Object.values(APPOINTMENT_ERRORS), STALE_VERSION_CODE]) {
      for (const texts of [ar, en]) {
        expect(textOf(texts.errors, code)).withContext(code).toEqual(jasmine.any(String));
      }
      expect(textOf(ar.errors, code)).not.toBe(textOf(en.errors, code));
    }
  });
});
