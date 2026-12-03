import { HttpClient, HttpContext, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable, map } from 'rxjs';

import {
  Center,
  CenterRequest,
  CreateSpecialtyRequest,
  GovernorateItem,
  OrganizationProfile,
  OrganizationUpdate,
  Page,
  RenameSpecialtyRequest,
  Specialty,
  SpecialtyCatalogItem,
  Tagged,
} from './admin.models';

/** Admin API base, same origin through the gateway (app.localhost). */
export const ADMIN_API = '/api/v1/admin';

/**
 * Writes skip the generic error toast: the pages show the error themselves (412 → reload,
 * codes → errors.<code>, field errors next to the fields).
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

/** Organization profile (UC-4). */
@Injectable({ providedIn: 'root' })
export class AdminOrganizationApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${ADMIN_API}/organization`;

  get(): Observable<Tagged<OrganizationProfile>> {
    return this.http.get<OrganizationProfile>(this.url, { observe: 'response' }).pipe(map(tagged));
  }

  update(body: OrganizationUpdate, etag: string): Observable<Tagged<OrganizationProfile>> {
    return this.http
      .put<OrganizationProfile>(this.url, body, {
        observe: 'response',
        headers: { 'If-Match': etag },
        context: quiet(),
      })
      .pipe(map(tagged));
  }
}

/** Specialties (UC-5). No DELETE: disable and enable. */
@Injectable({ providedIn: 'root' })
export class AdminSpecialtiesApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${ADMIN_API}/specialties`;

  list(): Observable<Specialty[]> {
    return this.http.get<Specialty[]>(this.url);
  }

  get(specialtyId: string): Observable<Tagged<Specialty>> {
    return this.http
      .get<Specialty>(`${this.url}/${id(specialtyId)}`, { observe: 'response' })
      .pipe(map(tagged));
  }

  create(body: CreateSpecialtyRequest): Observable<Specialty> {
    return this.http.post<Specialty>(this.url, body, { context: quiet() });
  }

  rename(
    specialtyId: string,
    body: RenameSpecialtyRequest,
    etag: string,
  ): Observable<Tagged<Specialty>> {
    return this.http
      .put<Specialty>(`${this.url}/${id(specialtyId)}`, body, {
        observe: 'response',
        headers: { 'If-Match': etag },
        context: quiet(),
      })
      .pipe(map(tagged));
  }

  disable(specialtyId: string): Observable<Specialty> {
    return this.http.post<Specialty>(`${this.url}/${id(specialtyId)}/disable`, null, {
      context: quiet(),
    });
  }

  enable(specialtyId: string): Observable<Specialty> {
    return this.http.post<Specialty>(`${this.url}/${id(specialtyId)}/enable`, null, {
      context: quiet(),
    });
  }
}

/** Centers (UC-6). No DELETE: deactivate and reactivate. */
@Injectable({ providedIn: 'root' })
export class AdminCentersApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${ADMIN_API}/centers`;

  list(page = 0, size = 100, active?: boolean): Observable<Page<Center>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (active !== undefined) {
      params = params.set('active', active);
    }
    return this.http.get<Page<Center>>(this.url, { params });
  }

  get(centerId: string): Observable<Tagged<Center>> {
    return this.http
      .get<Center>(`${this.url}/${id(centerId)}`, { observe: 'response' })
      .pipe(map(tagged));
  }

  create(body: CenterRequest): Observable<Center> {
    return this.http.post<Center>(this.url, body, { context: quiet() });
  }

  update(centerId: string, body: CenterRequest, etag: string): Observable<Tagged<Center>> {
    return this.http
      .put<Center>(`${this.url}/${id(centerId)}`, body, {
        observe: 'response',
        headers: { 'If-Match': etag },
        context: quiet(),
      })
      .pipe(map(tagged));
  }

  deactivate(centerId: string): Observable<Center> {
    return this.http.post<Center>(`${this.url}/${id(centerId)}/deactivate`, null, {
      context: quiet(),
    });
  }

  reactivate(centerId: string): Observable<Center> {
    return this.http.post<Center>(`${this.url}/${id(centerId)}/reactivate`, null, {
      context: quiet(),
    });
  }
}

/** Global reference lists for the admin screens. */
@Injectable({ providedIn: 'root' })
export class AdminReferenceApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${ADMIN_API}/reference`;

  specialtyCatalog(): Observable<SpecialtyCatalogItem[]> {
    return this.http.get<SpecialtyCatalogItem[]>(`${this.url}/specialty-catalog`);
  }

  governorates(): Observable<GovernorateItem[]> {
    return this.http.get<GovernorateItem[]>(`${this.url}/governorates`);
  }
}
