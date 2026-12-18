import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable, map } from 'rxjs';

import {
  CoverageView,
  DeactivateRequest,
  DoctorOption,
  PatientDetail,
  PatientIdentity,
  PatientPageRequest,
  PatientSearchRequest,
  PatientSearchResult,
  PatientStatusView,
  PayerOption,
  ProvisionalPatient,
  ProvisionalRequest,
} from './patients.models';
import { IntakeQr } from '../admin/settings/patient-settings.models';
import {
  GuardianInput,
  GuardianView,
  RegisterRequest,
  RegistrationResult,
} from './register/register.models';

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

  /** One page of patients: the key (none = the user's centers) and paging, all in the body. */
  search(key: PatientSearchRequest, paging: PatientPageRequest): Observable<PatientSearchResult> {
    return this.http
      .post<PatientSearchResult>(
        `${PATIENTS_API}/search`,
        { ...key, ...paging },
        { context: quiet() },
      )
      .pipe(
        map((result) => {
          const content = result.content ?? [];
          return {
            content,
            totalElements: result.totalElements ?? content.length,
            totalPages: result.totalPages ?? (content.length ? 1 : 0),
          };
        }),
      );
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

  /** Patient detail (LLD-PAT-03 §8): IDs masked. */
  get(patientId: string): Observable<PatientDetail> {
    return this.http.get<PatientDetail>(`${PATIENTS_API}/${patientId}`, { context: quiet() });
  }

  /**
   * Guardians of a patient (LLD-PAT-03 §8): IDs masked, active first, ended ones as history. Each
   * read is audited on the server, so the detail page only asks when the Guardians tab is opened.
   */
  guardians(patientId: string): Observable<GuardianView[]> {
    return this.http.get<GuardianView[]>(`${PATIENTS_API}/${patientId}/guardians`, {
      context: quiet(),
    });
  }

  /** Coverages of a patient (LLD-PAT-03 §4): payer names included, active first. Audited. */
  coverages(patientId: string): Observable<CoverageView[]> {
    return this.http.get<CoverageView[]>(`${PATIENTS_API}/${patientId}/coverages`, {
      context: quiet(),
    });
  }

  /** Active payers of the org, for the Coverage step's insurance company select. */
  payers(): Observable<PayerOption[]> {
    return this.http.get<PayerOption[]>(`${PATIENTS_API}/reference/payers`);
  }

  /** "Show" on the identifiers (audited): full IDs. The caller keeps them briefly, never caches. */
  identity(patientId: string): Observable<PatientIdentity> {
    return this.http.get<PatientIdentity>(`${PATIENTS_API}/${patientId}/identity`, {
      context: quiet(),
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  /** "Set inactive" (LLD-PAT-03 §3): receptionists only. */
  deactivate(patientId: string, body: DeactivateRequest): Observable<PatientStatusView> {
    return this.http.post<PatientStatusView>(`${PATIENTS_API}/${patientId}/deactivate`, body, {
      context: quiet(),
    });
  }

  /** Active doctors of the org, for the DECEASED confirming-doctor picker. */
  doctors(): Observable<DoctorOption[]> {
    return this.http.get<DoctorOption[]>(`${PATIENTS_API}/reference/doctors`, {
      context: quiet(),
    });
  }

  /** "Reactivate" on the duplicate card and the patient detail (LLD-PAT-03 §3). */
  reactivate(patientId: string, note: string): Observable<unknown> {
    return this.http.post(
      `${PATIENTS_API}/${patientId}/reactivate`,
      { note },
      {
        context: quiet(),
      },
    );
  }

  /** Check-in QR of each of the receptionist's active centers (LLD-PAT-03 §6, §8). */
  intakeQr(): Observable<IntakeQr[]> {
    return this.http.get<IntakeQr[]>(`${PATIENTS_API}/intake-qr`);
  }
}
