import { HttpClient, HttpContext, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Center,
  CenterRequest,
  CentersBackend,
  CreateSpecialtyRequest,
  IDEMPOTENCY_KEY_HEADER,
  Page,
  RenameSpecialtyRequest,
  SKIP_ERROR_TOAST,
  SpecialtiesBackend,
  Specialty,
  Tagged,
} from '@clingrove/ui';
import { Observable, map } from 'rxjs';

import { PLATFORM_API } from './organizations-api';

/**
 * Writes skip the generic error toast: the tabs and forms show the error themselves
 * (412 → reload, codes → errors.<code>, field errors next to the fields).
 */
function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/** The response with its ETag; falls back to the version as an entity tag (`"3"`). */
function tagged<T extends { version: number }>(response: HttpResponse<T>): Tagged<T> {
  const value = response.body as T;
  return { value, etag: response.headers.get('ETag') ?? `"${value.version}"` };
}

function id(value: string): string {
  return encodeURIComponent(value);
}

/**
 * Specialties and centers of one organization, for the Super User
 * (`/api/v1/platform/organizations/{orgId}/specialties` and `/centers`, LLD-TA-01 §5.2, §5.3).
 * Creates send an Idempotency-Key, updates If-Match. No DELETE: disable / deactivate.
 */
@Injectable({ providedIn: 'root' })
export class OrgSetupApi {
  private readonly http = inject(HttpClient);

  specialties(orgId: string): SpecialtiesBackend {
    const http = this.http;
    const url = `${PLATFORM_API}/organizations/${id(orgId)}/specialties`;
    return {
      list: (): Observable<Specialty[]> => http.get<Specialty[]>(url),
      get: (specialtyId: string): Observable<Tagged<Specialty>> =>
        http.get<Specialty>(`${url}/${id(specialtyId)}`, { observe: 'response' }).pipe(map(tagged)),
      create: (body: CreateSpecialtyRequest, idempotencyKey: string): Observable<Specialty> =>
        http.post<Specialty>(url, body, {
          headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
          context: quiet(),
        }),
      rename: (
        specialtyId: string,
        body: RenameSpecialtyRequest,
        etag: string,
      ): Observable<Tagged<Specialty>> =>
        http
          .put<Specialty>(`${url}/${id(specialtyId)}`, body, {
            observe: 'response',
            headers: { 'If-Match': etag },
            context: quiet(),
          })
          .pipe(map(tagged)),
      disable: (specialtyId: string): Observable<Specialty> =>
        http.post<Specialty>(`${url}/${id(specialtyId)}/disable`, null, { context: quiet() }),
      enable: (specialtyId: string): Observable<Specialty> =>
        http.post<Specialty>(`${url}/${id(specialtyId)}/enable`, null, { context: quiet() }),
    };
  }

  centers(orgId: string): CentersBackend {
    const http = this.http;
    const url = `${PLATFORM_API}/organizations/${id(orgId)}/centers`;
    return {
      list: (page = 0, size = 100, active?: boolean): Observable<Page<Center>> => {
        let params = new HttpParams().set('page', page).set('size', size);
        if (active !== undefined) {
          params = params.set('active', active);
        }
        return http.get<Page<Center>>(url, { params });
      },
      get: (centerId: string): Observable<Tagged<Center>> =>
        http.get<Center>(`${url}/${id(centerId)}`, { observe: 'response' }).pipe(map(tagged)),
      create: (body: CenterRequest, idempotencyKey: string): Observable<Center> =>
        http.post<Center>(url, body, {
          headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
          context: quiet(),
        }),
      update: (centerId: string, body: CenterRequest, etag: string): Observable<Tagged<Center>> =>
        http
          .put<Center>(`${url}/${id(centerId)}`, body, {
            observe: 'response',
            headers: { 'If-Match': etag },
            context: quiet(),
          })
          .pipe(map(tagged)),
      deactivate: (centerId: string): Observable<Center> =>
        http.post<Center>(`${url}/${id(centerId)}/deactivate`, null, { context: quiet() }),
      reactivate: (centerId: string): Observable<Center> =>
        http.post<Center>(`${url}/${id(centerId)}/reactivate`, null, { context: quiet() }),
    };
  }
}
