import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ClgStepper, FormErrorsService, ToastService } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { translocoTesting } from '../../testing';
import { IDEMPOTENCY_KEY_HEADER } from '../organizations-api';
import { OrganizationWizard } from './organization-wizard';
import { OrganizationWizardStore } from './organization-wizard.store';
import { STEP_CENTERS, STEP_ORGANIZATION, STEP_ORG_ADMIN, STEP_REVIEW } from './server-errors';
import { CATALOG, GOVERNORATES, fillValid } from './wizard-testing';

const URL = '/api/v1/platform/organizations';

describe('OrganizationWizard', () => {
  let backend: HttpTestingController;

  async function render() {
    TestBed.configureTestingModule({
      imports: [OrganizationWizard, translocoTesting()],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(OrganizationWizard);
    backend.expectOne(`/api/v1/platform/reference/specialty-catalog`).flush(CATALOG);
    backend.expectOne(`/api/v1/platform/reference/governorates`).flush(GOVERNORATES);
    await fixture.whenStable();
    const store = fixture.debugElement.injector.get(OrganizationWizardStore);
    const stepper = fixture.debugElement.query((d) => d.componentInstance instanceof ClgStepper)
      .componentInstance as ClgStepper;
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, store, stepper, el, navigate };
  }

  async function goToReview(h: Awaited<ReturnType<typeof render>>) {
    fillValid(h.store);
    for (let step = 0; step < STEP_REVIEW; step++) {
      h.el.querySelector<HTMLButtonElement>('[data-testid="next"]')?.click();
      await h.fixture.whenStable();
    }
  }

  afterEach(() => backend.verify());

  it('Next stays on a step with errors', async () => {
    const { el, stepper, fixture } = await render();
    el.querySelector<HTMLButtonElement>('[data-testid="next"]')?.click();
    await fixture.whenStable();
    expect(stepper.selectedIndex).toBe(STEP_ORGANIZATION);
    expect(el.querySelector('[data-testid="input-error"]')).not.toBeNull();
  });

  it('creates with the Idempotency-Key and the request shape of LLD-TA-01 §9.1', async () => {
    const h = await render();
    await goToReview(h);
    expect(h.stepper.selectedIndex).toBe(STEP_REVIEW);
    expect(h.store.hasUnsavedChanges()).toBeTrue();

    h.el.querySelector<HTMLButtonElement>('[data-testid="create"]')?.click();
    const req = backend.expectOne(URL);
    expect(req.request.headers.get(IDEMPOTENCY_KEY_HEADER)).toBe(h.store.idempotencyKey());
    const body = req.request.body;
    expect(body.organization.email).toBe('info@a.example');
    expect(body.organization.representative.mobile).toBe('01001234567');
    expect(body.organization.etaActivityCode).toBeNull();
    expect(body.specialties).toEqual([{ catalogCode: 'DENTISTRY' }]);
    expect(body.centers[0]).toEqual(
      jasmine.objectContaining({ ref: 'c1', nameEn: 'Nasr City', specialties: ['DENTISTRY'] }),
    );
    expect(body.orgAdmin.doctor).toBeNull();
    req.flush({ orgId: 'org-1' }, { status: 201, statusText: 'Created' });
    await h.fixture.whenStable();

    expect(h.navigate).toHaveBeenCalledWith(['/organizations', 'org-1']);
    expect(h.store.hasUnsavedChanges()).toBeFalse();
  });

  it('a duplicate CR goes back to step 1 with the message on the field, and a new key', async () => {
    const h = await render();
    await goToReview(h);
    const firstKey = h.store.idempotencyKey();
    h.el.querySelector<HTMLButtonElement>('[data-testid="create"]')?.click();
    backend
      .expectOne(URL)
      .flush(
        { status: 409, code: 'organization.duplicate-cr', title: 'x', detail: 'server text' },
        { status: 409, statusText: 'Conflict' },
      );
    await h.fixture.whenStable();

    const t = TestBed.inject(TranslocoService);
    expect(h.stepper.selectedIndex).toBe(STEP_ORGANIZATION);
    expect(TestBed.inject(FormErrorsService).errors()).toEqual({
      'organization.commercialRegistrationNo': t.translate('errors.organization.duplicate-cr'),
    });
    expect(
      h.el
        .querySelector('input[name="organization.commercialRegistrationNo"]')
        ?.closest('clg-input')
        ?.querySelector('[data-testid="input-error"]')
        ?.textContent?.trim(),
    ).toBe(t.translate('errors.organization.duplicate-cr'));
    expect(TestBed.inject(ToastService).toasts().length).toBe(0);
    expect(h.store.idempotencyKey()).not.toBe(firstKey);
  });

  it('a server failure keeps the key so the retry is safe', async () => {
    const h = await render();
    await goToReview(h);
    const key = h.store.idempotencyKey();
    h.el.querySelector<HTMLButtonElement>('[data-testid="create"]')?.click();
    backend.expectOne(URL).flush(null, { status: 503, statusText: 'Unavailable' });
    await h.fixture.whenStable();
    expect(TestBed.inject(ToastService).toasts()[0].kind).toBe('error');
    expect(h.stepper.selectedIndex).toBe(STEP_REVIEW);

    h.el.querySelector<HTMLButtonElement>('[data-testid="create"]')?.click();
    const retry = backend.expectOne(URL);
    expect(retry.request.headers.get(IDEMPOTENCY_KEY_HEADER)).toBe(key);
    retry.flush({ orgId: 'org-1' });
    TestBed.inject(ToastService).clear();
  });

  it('the review shows centers and the Org Admin typed after the specialties step', async () => {
    const h = await render();
    const next = async () => {
      h.el.querySelector<HTMLButtonElement>('[data-testid="next"]')?.click();
      await h.fixture.whenStable();
    };
    // Steps 1-2 first, as fillValid does them.
    fillValid(h.store);
    const center = h.store.centers.at(0);
    center.reset();
    h.store.orgAdmin.reset();
    await next();
    await next();
    expect(h.stepper.selectedIndex).toBe(STEP_CENTERS);

    center.patchValue({
      nameAr: 'المعادي',
      nameEn: 'Maadi',
      mohLicenseNo: 'MOH-2',
      mohLicenseExpiry: '2099-06-30',
      governorateCode: 'CAI',
      city: 'القاهرة',
      address: 'شارع 3',
      phone: '01001234567',
    });
    h.store.toggleCenterSpecialty(center, 'DENTISTRY', true);
    await next();
    expect(h.stepper.selectedIndex).toBe(STEP_ORG_ADMIN);

    h.store.orgAdmin.patchValue({
      fullNameAr: 'منى',
      fullNameEn: 'Mona',
      email: 'mona@a.example',
      mobile: '01112345678',
    });
    await next();
    expect(h.stepper.selectedIndex).toBe(STEP_REVIEW);

    const review = h.el.querySelector('[data-testid="review"]')?.textContent ?? '';
    expect(review).toContain('Maadi');
    expect(review).toContain('mona@a.example');
    expect(review).toContain('Mona');
  });

  it('keeps nothing in localStorage or sessionStorage', async () => {
    localStorage.removeItem('clingrove.lang');
    const before = [localStorage.length, sessionStorage.length];
    const h = await render();
    await goToReview(h);
    expect([localStorage.length, sessionStorage.length]).toEqual(before);
  });
});
