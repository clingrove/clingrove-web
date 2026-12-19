import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';

import { translocoTesting } from '../testing';
import { OrganizationSummaryPage } from './organization-summary';
import { OrganizationSummary } from './organizations.models';

const URL = '/api/v1/platform/organizations/o-1';
const SPECIALTIES_URL = `${URL}/specialties`;
const CENTERS_URL = `${URL}/centers`;

const ORG: OrganizationSummary = {
  id: 'o-1',
  legalNameAr: 'منشأة العرض',
  legalNameEn: 'Demo Org',
  commercialRegistrationNo: '900000000001',
  governorateCode: 'CAI',
  subscriptionPlan: 'STANDARD',
  status: 'ACTIVE',
  createdAt: '2026-12-15T10:00:00Z',
  orgAdminLoginStatus: 'INVITED',
};

describe('OrganizationSummaryPage', () => {
  let backend: HttpTestingController;

  async function render(query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [OrganizationSummaryPage, translocoTesting()],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ orgId: 'o-1' })),
            queryParamMap: of(convertToParamMap(query)),
          },
        },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(OrganizationSummaryPage);
    // Not whenStable(): it would wait for the requests flushed below.
    TestBed.tick();
    backend.expectOne('/api/v1/platform/reference/governorates').flush([]);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => backend.verify());

  it('shows a placeholder while loading, then the name as the page title', async () => {
    const { fixture, el } = await render();
    expect(el.querySelector('[data-testid="summary-skeleton"]')).not.toBeNull();

    backend.expectOne(URL).flush(ORG);
    await fixture.whenStable();
    backend.expectOne(SPECIALTIES_URL).flush([]);
    expect(el.querySelector('[data-testid="summary-skeleton"]')).toBeNull();
    expect(el.querySelector('h2 [data-testid="org-name"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="no-invite-hint"]')).toBeNull();
    expect(el.querySelector<HTMLButtonElement>('[data-testid="resend-invite"]')?.disabled).toBe(
      false,
    );
  });

  it('says why Resend invite is disabled when there is no invite', async () => {
    const { fixture, el } = await render();
    backend.expectOne(URL).flush({ ...ORG, orgAdminLoginStatus: null });
    await fixture.whenStable();
    backend.expectOne(SPECIALTIES_URL).flush([]);
    const resend = el.querySelector<HTMLButtonElement>('[data-testid="resend-invite"]')!;
    expect(resend.disabled).toBeTrue();
    expect(resend.getAttribute('aria-describedby')).toBe('no-invite-hint');
    expect(el.querySelector('#no-invite-hint')).not.toBeNull();
  });

  it('shows "not found" without a retry for an unknown organization', async () => {
    const { fixture, el } = await render();
    backend.expectOne(URL).flush(null, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    const error = el.querySelector('[data-testid="load-error"]');
    expect(error?.textContent).toContain(
      TestBed.inject(TranslocoService).translate('errors.organization.not-found'),
    );
    expect(error?.querySelector('button')).toBeNull();
  });

  it('offers a retry after a server error and loads again', async () => {
    const { fixture, el } = await render();
    backend.expectOne(URL).flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    const error = el.querySelector('[data-testid="load-error"]');
    expect(error?.textContent).toContain(
      TestBed.inject(TranslocoService).translate('common.errors.server'),
    );

    error?.querySelector<HTMLButtonElement>('button')?.click();
    TestBed.tick();
    backend.expectOne(URL).flush(ORG);
    await fixture.whenStable();
    backend.expectOne(SPECIALTIES_URL).flush([]);
    expect(el.querySelector('[data-testid="load-error"]')).toBeNull();
    expect(el.querySelector('[data-testid="org-name"]')).not.toBeNull();
  });

  it('shows the Specialties tab first, as an ARIA tab with its panel', async () => {
    const { fixture, el } = await render();
    backend.expectOne(URL).flush(ORG);
    await fixture.whenStable();
    backend.expectOne(SPECIALTIES_URL).flush([]);
    await fixture.whenStable();
    const tab = el.querySelector('[data-testid="tab-specialties"]')!;
    expect(tab.getAttribute('role')).toBe('tab');
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(el.querySelector('[data-testid="tab-centers"]')?.getAttribute('aria-selected')).toBe(
      'false',
    );
    const panel = el.querySelector('[role="tabpanel"]')!;
    expect(panel.getAttribute('aria-labelledby')).toBe('org-tab-specialties');
    expect(panel.querySelector('app-org-specialties-tab')).not.toBeNull();
  });

  it('opens the Centers tab from ?tab=centers', async () => {
    const { fixture, el } = await render({ tab: 'centers' });
    backend.expectOne(URL).flush(ORG);
    await fixture.whenStable();
    backend
      .expectOne((r) => r.url === CENTERS_URL)
      .flush({
        content: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 0,
      });
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="tab-centers"]')?.getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(el.querySelector('app-org-centers-tab')).not.toBeNull();
  });

  it('switches tabs on click and keeps the choice in the URL', async () => {
    const { fixture, el } = await render();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    backend.expectOne(URL).flush(ORG);
    await fixture.whenStable();
    backend.expectOne(SPECIALTIES_URL).flush([]);
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="tab-centers"]')!.click();
    await fixture.whenStable();
    backend
      .expectOne((r) => r.url === CENTERS_URL)
      .flush({
        content: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 0,
      });
    await fixture.whenStable();
    expect(el.querySelector('app-org-centers-tab')).not.toBeNull();
    expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual({ tab: 'centers' });
  });
});
