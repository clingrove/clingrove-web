import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable, map } from 'rxjs';

import { Tagged } from '../admin.models';
import {
  IntakeQr,
  Payer,
  PayerRequest,
  ReferralSource,
  ReferralSourceRequest,
  SettingsKind,
} from './patient-settings.models';

/** patient-service clinic settings, Org Admin only (LLD-PAT-03 §8). */
export const PATIENT_SETTINGS_API = '/api/v1/admin/patient-settings';

function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

function tagged<T extends { version: number }>(response: HttpResponse<T>): Tagged<T> {
  const value = response.body as T;
  return { value, etag: response.headers.get('ETag') ?? `"${value.version}"` };
}

/** One settings list (payers or referral sources): same endpoints, different body. */
export class SettingsListApi<T extends { id: string; version: number }, R> {
  private readonly url: string;

  constructor(
    private readonly http: HttpClient,
    kind: SettingsKind,
  ) {
    this.url = `${PATIENT_SETTINGS_API}/${kind}`;
  }

  list(): Observable<T[]> {
    return this.http.get<T[]>(this.url);
  }

  get(id: string): Observable<Tagged<T>> {
    return this.http
      .get<T>(`${this.url}/${encodeURIComponent(id)}`, { observe: 'response' })
      .pipe(map(tagged));
  }

  create(body: R): Observable<T> {
    return this.http.post<T>(this.url, body, { context: quiet() });
  }

  update(id: string, body: R, etag: string): Observable<Tagged<T>> {
    return this.http
      .put<T>(`${this.url}/${encodeURIComponent(id)}`, body, {
        observe: 'response',
        headers: { 'If-Match': etag },
        context: quiet(),
      })
      .pipe(map(tagged));
  }

  setActive(id: string, active: boolean): Observable<T> {
    const action = active ? 'enable' : 'disable';
    return this.http.post<T>(`${this.url}/${encodeURIComponent(id)}/${action}`, null, {
      context: quiet(),
    });
  }
}

/** Payers, referral sources and check-in QR rotation. No DELETE: disable and enable. */
@Injectable({ providedIn: 'root' })
export class PatientSettingsApi {
  private readonly http = inject(HttpClient);

  readonly payers = new SettingsListApi<Payer, PayerRequest>(this.http, 'payers');
  readonly referralSources = new SettingsListApi<ReferralSource, ReferralSourceRequest>(
    this.http,
    'referral-sources',
  );

  list(
    kind: SettingsKind,
  ): SettingsListApi<Payer | ReferralSource, PayerRequest | ReferralSourceRequest> {
    return (kind === 'payers' ? this.payers : this.referralSources) as SettingsListApi<
      Payer | ReferralSource,
      PayerRequest | ReferralSourceRequest
    >;
  }

  /** New QR version for the center: old printed codes stop working. */
  rotateIntakeToken(centerId: string): Observable<IntakeQr> {
    return this.http.post<IntakeQr>(
      `${PATIENT_SETTINGS_API}/centers/${encodeURIComponent(centerId)}/intake-token/rotate`,
      null,
      { context: quiet() },
    );
  }
}
