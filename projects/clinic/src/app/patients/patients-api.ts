import { HttpClient, HttpContext } from '@angular/common/http';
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
}
