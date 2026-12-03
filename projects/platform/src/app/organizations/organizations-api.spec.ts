import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';

import { IDEMPOTENCY_KEY_HEADER, OrganizationsApi } from './organizations-api';
import { CreateOrganizationRequest } from './organizations.models';

describe('OrganizationsApi', () => {
  let api: OrganizationsApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(OrganizationsApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('create sends the Idempotency-Key header and skips the generic error toast', () => {
    const body = { organization: {} } as CreateOrganizationRequest;
    let orgId: string | undefined;
    api.create(body, 'key-123').subscribe((r) => (orgId = r.orgId));

    const req = backend.expectOne('/api/v1/platform/organizations');
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get(IDEMPOTENCY_KEY_HEADER)).toBe('key-123');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBeTrue();
    expect(req.request.body).toBe(body);
    req.flush({ orgId: 'org-1' }, { status: 201, statusText: 'Created' });
    expect(orgId).toBe('org-1');
  });

  it('the same key goes out again on a retry', () => {
    const body = { organization: {} } as CreateOrganizationRequest;
    api.create(body, 'key-1').subscribe({ error: () => undefined });
    backend.expectOne('/api/v1/platform/organizations').flush(null, {
      status: 503,
      statusText: 'Unavailable',
    });
    api.create(body, 'key-1').subscribe();
    const retry = backend.expectOne('/api/v1/platform/organizations');
    expect(retry.request.headers.get(IDEMPOTENCY_KEY_HEADER)).toBe('key-1');
    retry.flush({ orgId: 'org-1' });
  });

  it('list sends page, size and only the filters that are set', () => {
    api.list({ page: 2, size: 20, status: 'ACTIVE', q: '  Nile ' }).subscribe();
    const req = backend.expectOne((r) => r.url === '/api/v1/platform/organizations');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('size')).toBe('20');
    expect(req.request.params.get('status')).toBe('ACTIVE');
    expect(req.request.params.get('q')).toBe('Nile');
    req.flush({ content: [], page: 2, size: 20, totalElements: 0, totalPages: 0 });

    api.list({ page: 0, size: 20, status: null, q: ' ' }).subscribe();
    const plain = backend.expectOne((r) => r.url === '/api/v1/platform/organizations');
    expect(plain.request.params.has('status')).toBeFalse();
    expect(plain.request.params.has('q')).toBeFalse();
    plain.flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  });

  it('get, resendInvite and the reference lists use the platform paths', () => {
    api.get('o-1').subscribe();
    backend.expectOne('/api/v1/platform/organizations/o-1').flush({});
    api.resendInvite('o-1').subscribe();
    const resend = backend.expectOne('/api/v1/platform/organizations/o-1/org-admin/resend-invite');
    expect(resend.request.method).toBe('POST');
    expect(resend.request.headers.has(IDEMPOTENCY_KEY_HEADER)).toBeFalse();
    resend.flush(null, { status: 202, statusText: 'Accepted' });
    api.specialtyCatalog().subscribe();
    backend.expectOne('/api/v1/platform/reference/specialty-catalog').flush([]);
    api.governorates().subscribe();
    backend.expectOne('/api/v1/platform/reference/governorates').flush([]);
  });
});
