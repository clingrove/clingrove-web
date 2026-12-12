import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable, map } from 'rxjs';

import {
  PatientSearchRequest,
  PatientSearchResult,
  PatientSummary,
  ProvisionalPatient,
  ProvisionalRequest,
} from './patients.models';
import { GuardianInput, RegisterRequest, RegistrationResult } from './register/register.models';

/** Patient API base, same origin through the gateway (app.localhost). */
export const PATIENTS_API = '/api/v1/patients';

/** The pages show these errors themselves (field errors, errors.<code>). */
function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/** Receptionist / doctor patient API. Personal data only ever travels in POST bodies. */
@Injectable({ providedIn: 'root' })
export class PatientsApi {
  private readonly http = inject(HttpClient);

  search(body: PatientSearchRequest): Observable<PatientSummary[]> {
    return this.http
      .post<PatientSearchResult>(`${PATIENTS_API}/search`, body, { context: quiet() })
      .pipe(map((result) => result.content ?? []));
  }

  createProvisional(body: ProvisionalRequest): Observable<ProvisionalPatient> {
    return this.http.post<ProvisionalPatient>(`${PATIENTS_API}/provisional`, body, {
      context: quiet(),
    });
  }

  /** 201 registered; 200 when a Provisional was linked to an existing patient. */
  register(body: RegisterRequest): Observable<HttpResponse<RegistrationResult>> {
    return this.http.post<RegistrationResult>(PATIENTS_API, body, {
      context: quiet(),
      observe: 'response',
    });
  }

  /** English suggestion for an Arabic name (local dictionary on the server). */
  transliterate(nameAr: string): Observable<string> {
    return this.http
      .post<{ nameEn: string }>(`${PATIENTS_API}/transliterate`, { nameAr }, { context: quiet() })
      .pipe(map((result) => result.nameEn ?? ''));
  }

  /** "Same child – add guardian" on the duplicate card. */
  addGuardian(patientId: string, guardian: GuardianInput): Observable<unknown> {
    return this.http.post(`${PATIENTS_API}/${patientId}/guardians`, guardian, {
      context: quiet(),
    });
  }

  /** "Reactivate" on the duplicate card (LLD-PAT-03 §3). */
  reactivate(patientId: string, note: string): Observable<unknown> {
    return this.http.post(
      `${PATIENTS_API}/${patientId}/reactivate`,
      { note },
      {
        context: quiet(),
      },
    );
  }
}
