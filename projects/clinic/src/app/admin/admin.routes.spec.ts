import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { problemDetailsInterceptor } from '@clingrove/ui';

import { translocoTesting } from '../testing';
import { GOVERNORATES } from './admin-testing';
import { ADMIN_ROUTES } from './admin.routes';
import { CenterForm } from './centers/center-form';

/** Stands in for the centers list so a redirect to it makes no HTTP call of its own. */
@Component({ template: 'list' })
class CentersListStub {}

const ID = '3f2b8c1e-4d5a-4b6c-9e7f-0a1b2c3d4e5f';

describe('ADMIN_ROUTES: centers', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  beforeEach(async () => {
    const children: Routes = ADMIN_ROUTES.map((r) =>
      r.path === 'centers' ? { path: 'centers', component: CentersListStub } : r,
    );
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'admin', children }], withComponentInputBinding()),
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => backend.verify());

  const url = () => TestBed.inject(Router).url;

  it('/admin/centers/new redirects to the list; no HTTP call', async () => {
    await harness.navigateByUrl('/admin/centers/new');
    expect(url()).toBe('/admin/centers');
    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(CentersListStub);
  });

  for (const bad of ['abc', '123', 'not-a-uuid-at-all-0000000000000000']) {
    it(`/admin/centers/${bad} (not a UUID) redirects to the list; no HTTP call`, async () => {
      await harness.navigateByUrl(`/admin/centers/${bad}`);
      expect(url()).toBe('/admin/centers');
      expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(CentersListStub);
    });
  }

  it('a UUID opens CenterForm and reads that center', async () => {
    const form = await harness.navigateByUrl(`/admin/centers/${ID}`, CenterForm);
    expect(url()).toBe(`/admin/centers/${ID}`);
    expect(form.id()).toBe(ID);
    await harness.fixture.whenStable();
    backend.expectOne('/api/v1/admin/reference/governorates').flush(GOVERNORATES);
    await harness.fixture.whenStable();
    backend.expectOne(`/api/v1/admin/centers/${ID}`);
  });
});
