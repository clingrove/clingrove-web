import { HttpClient, HttpContext, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable, map } from 'rxjs';

import { ADMIN_API } from './admin-api';
import {
  Page,
  StaffCreateRequest,
  StaffDetail,
  StaffItem,
  StaffUpdateRequest,
  Tagged,
} from './admin.models';

/** Retry key header of POST /staff: the same key and body return the same response. */
export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

function tagged(response: HttpResponse<StaffDetail>): Tagged<StaffDetail> {
  const value = response.body as StaffDetail;
  return { value, etag: response.headers.get('ETag') ?? `"${value.version}"` };
}

/**
 * Receptionists and their logins (tenant-admin, LLD-PAT-03 §6). No DELETE: deactivate and
 * reactivate. The list never carries the email or the mobile.
 */
@Injectable({ providedIn: 'root' })
export class StaffApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${ADMIN_API}/staff`;

  list(page = 0, size = 20): Observable<Page<StaffItem>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<StaffItem>>(this.url, { params });
  }

  get(staffId: string): Observable<Tagged<StaffDetail>> {
    return this.http
      .get<StaffDetail>(`${this.url}/${encodeURIComponent(staffId)}`, { observe: 'response' })
      .pipe(map(tagged));
  }

  /** `idempotencyKey`: one per create attempt, reused on retry. */
  create(body: StaffCreateRequest, idempotencyKey: string): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(this.url, body, {
      headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
      context: quiet(),
    });
  }

  update(staffId: string, body: StaffUpdateRequest, etag: string): Observable<Tagged<StaffDetail>> {
    return this.http
      .put<StaffDetail>(`${this.url}/${encodeURIComponent(staffId)}`, body, {
        observe: 'response',
        headers: { 'If-Match': etag },
        context: quiet(),
      })
      .pipe(map(tagged));
  }

  replaceCenters(
    staffId: string,
    centerIds: string[],
    etag: string,
  ): Observable<Tagged<StaffDetail>> {
    return this.http
      .put<StaffDetail>(
        `${this.url}/${encodeURIComponent(staffId)}/centers`,
        { centerIds },
        { observe: 'response', headers: { 'If-Match': etag }, context: quiet() },
      )
      .pipe(map(tagged));
  }

  deactivate(staffId: string): Observable<StaffDetail> {
    return this.http.post<StaffDetail>(
      `${this.url}/${encodeURIComponent(staffId)}/deactivate`,
      null,
      { context: quiet() },
    );
  }

  reactivate(staffId: string): Observable<StaffDetail> {
    return this.http.post<StaffDetail>(
      `${this.url}/${encodeURIComponent(staffId)}/reactivate`,
      null,
      { context: quiet() },
    );
  }

  resendInvite(staffId: string): Observable<void> {
    return this.http.post<void>(`${this.url}/${encodeURIComponent(staffId)}/resend-invite`, null, {
      context: quiet(),
    });
  }
}
