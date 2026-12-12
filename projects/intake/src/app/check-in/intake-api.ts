import { HttpClient, HttpContext, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable } from 'rxjs';

import { AltchaChallenge } from './pow';
import { SubmissionRequest } from './intake.models';

/** Public intake API (LLD-PAT-02 §6), same origin through the gateway (intake.localhost). */
export const INTAKE_API = '/api/v1/public/intake';

/** Header of the session token (patient-service IntakeSessionFilter). */
export const SESSION_HEADER = 'X-Intake-Session';

/** POST centers/resolve. */
export interface ResolvedCenter {
  centerId: string;
  nameAr: string;
  nameEn: string;
  locales: string[];
}

/** 201 of POST sessions. */
export interface OpenedSession {
  sessionToken: string;
  expiresAt: string;
}

/** One entry of a reference list: a code, or a payer / referral source ID. */
export interface ReferenceOption {
  code: string;
  nameAr: string;
  nameEn: string;
}

export type ReferenceList = 'governorates' | 'nationalities' | 'payers' | 'referral-sources';

export type Outcome = 'REGISTERED' | 'GO_TO_DESK';

/** 200 of POST submissions: per person, in request order. */
export interface Submitted {
  results: { result: Outcome; mrn: string | null }[];
}

/** The page shows every error itself: no toasts (400 field errors still reach the forms). */
function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/**
 * Calls of the check-in app. The session token is passed in by the caller (IntakeStore keeps it
 * in memory only) and never written to browser storage or logged.
 */
@Injectable({ providedIn: 'root' })
export class IntakeApi {
  private readonly http = inject(HttpClient);

  resolve(centerToken: string): Observable<ResolvedCenter> {
    return this.http.post<ResolvedCenter>(
      `${INTAKE_API}/centers/resolve`,
      { centerToken },
      { context: quiet() },
    );
  }

  captcha(): Observable<AltchaChallenge> {
    return this.http.get<AltchaChallenge>(`${INTAKE_API}/captcha`, { context: quiet() });
  }

  openSession(centerToken: string, captchaSolution: string): Observable<OpenedSession> {
    return this.http.post<OpenedSession>(
      `${INTAKE_API}/sessions`,
      { centerToken, captchaSolution },
      { context: quiet() },
    );
  }

  transliterate(session: string, nameAr: string): Observable<{ nameEn: string }> {
    return this.http.post<{ nameEn: string }>(
      `${INTAKE_API}/transliterate`,
      { nameAr },
      // Not a form submit: its 400 must not replace the form's field errors.
      { context: quiet(), headers: headers(session) },
    );
  }

  reference(session: string, list: ReferenceList): Observable<ReferenceOption[]> {
    return this.http.get<ReferenceOption[]>(`${INTAKE_API}/reference/${list}`, {
      context: quiet(),
      headers: headers(session),
    });
  }

  submit(session: string, body: SubmissionRequest): Observable<Submitted> {
    return this.http.post<Submitted>(`${INTAKE_API}/submissions`, body, {
      context: quiet(),
      headers: headers(session),
    });
  }
}

function headers(session: string): HttpHeaders {
  return new HttpHeaders({ [SESSION_HEADER]: session });
}
