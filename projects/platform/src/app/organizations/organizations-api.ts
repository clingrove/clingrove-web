import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { IDEMPOTENCY_KEY_HEADER, SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable } from 'rxjs';

import {
  CreateOrganizationRequest,
  CreateOrganizationResponse,
  GovernorateItem,
  OrganizationQuery,
  OrganizationSummary,
  Page,
  SpecialtyCatalogItem,
} from './organizations.models';

/** Platform API base, same origin through the gateway (platform.localhost). */
export const PLATFORM_API = '/api/v1/platform';
export { IDEMPOTENCY_KEY_HEADER };

/** tenant-admin Platform API (LLD-TA-01 §9.1), Super User only. */
@Injectable({ providedIn: 'root' })
export class OrganizationsApi {
  private readonly http = inject(HttpClient);

  list(query: OrganizationQuery): Observable<Page<OrganizationSummary>> {
    let params = new HttpParams().set('page', query.page).set('size', query.size);
    if (query.status) {
      params = params.set('status', query.status);
    }
    const q = query.q?.trim();
    if (q) {
      params = params.set('q', q);
    }
    return this.http.get<Page<OrganizationSummary>>(`${PLATFORM_API}/organizations`, { params });
  }

  get(orgId: string): Observable<OrganizationSummary> {
    return this.http.get<OrganizationSummary>(
      `${PLATFORM_API}/organizations/${encodeURIComponent(orgId)}`,
    );
  }

  /**
   * Creates the whole organization in one request. The wizard shows the errors itself (mapped
   * to steps and fields), so the generic error toast is skipped.
   */
  create(
    request: CreateOrganizationRequest,
    idempotencyKey: string,
  ): Observable<CreateOrganizationResponse> {
    return this.http.post<CreateOrganizationResponse>(`${PLATFORM_API}/organizations`, request, {
      headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  resendInvite(orgId: string): Observable<void> {
    return this.http.post<void>(
      `${PLATFORM_API}/organizations/${encodeURIComponent(orgId)}/org-admin/resend-invite`,
      null,
    );
  }

  specialtyCatalog(): Observable<SpecialtyCatalogItem[]> {
    return this.http.get<SpecialtyCatalogItem[]>(`${PLATFORM_API}/reference/specialty-catalog`);
  }

  governorates(): Observable<GovernorateItem[]> {
    return this.http.get<GovernorateItem[]>(`${PLATFORM_API}/reference/governorates`);
  }
}
