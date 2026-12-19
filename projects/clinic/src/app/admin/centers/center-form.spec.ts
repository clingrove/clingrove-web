import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import { ClgCenterForm, ToastService } from '@clingrove/ui';

import { STALE_KEY } from '../admin-errors';
import { Center } from '../admin.models';
import { AdminHarness, GOVERNORATES, click, problem, setUp, texts, type } from '../admin-testing';
import { CenterForm } from './center-form';

const URL = '/api/v1/admin/centers';

const CENTER: Center = {
  id: 'c1',
  nameAr: 'فرع مدينة نصر',
  nameEn: 'Nasr City',
  mohLicenseNo: 'MOH-1',
  mohLicenseExpiry: '2020-01-01', // stored, already expired: may be kept
  licenseExpired: true,
  etaBranchCode: null,
  governorate: GOVERNORATES[0],
  city: 'Cairo',
  address: '1 Abbas St',
  phone: '+20223456789',
  specialties: [
    { id: 's2', nameAr: 'تجميل', nameEn: 'Aesthetics', active: false },
    { id: 's1', nameAr: 'طب الأسنان', nameEn: 'Dentistry', active: true },
  ],
  active: true,
  version: 2,
};

describe('CenterForm', () => {
  let h: AdminHarness<CenterForm>;

  async function render(lang: 'ar' | 'en' = 'ar') {
    h = setUp(CenterForm);
    TestBed.inject(LanguageService).use(lang, false);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    h.fixture.componentRef.setInput('id', 'c1');
    await h.fixture.whenStable();
    h.backend.expectOne(`/api/v1/admin/reference/governorates`).flush(GOVERNORATES);
    h.backend.expectOne(`${URL}/c1`).flush(CENTER, { headers: { ETag: '"2"' } });
    await h.fixture.whenStable();
  }

  function form() {
    return h.fixture.debugElement.query(By.directive(ClgCenterForm)).componentInstance
      .form as ClgCenterForm['form'];
  }

  afterEach(() => h.backend.verify());

  it('EN: specialties are read-only chips; no specialty list is read', async () => {
    await render('en');
    expect(texts(h.el, 'center-specialty-chip')).toEqual(['Aesthetics', 'Dentistry']);
    expect(h.el.querySelectorAll('[data-testid="center-specialty"]').length).toBe(0);
    h.backend.expectNone('/api/v1/admin/specialties');
    expect(h.el.textContent).toContain('Edit center');
  });

  it('AR/RTL: chips in Arabic', async () => {
    await render('ar');
    expect(texts(h.el, 'center-specialty-chip')).toEqual(['تجميل', 'طب الأسنان']);
  });

  it('edit: keeps the stored past expiry and saves the edited fields', async () => {
    await render('en');
    expect(form().valid).toBeTrue();
    type(h.el, 'nameEn', 'Nasr City Branch');
    type(h.el, 'city', 'New Cairo');
    type(h.el, 'etaBranchCode', 'B12');
    form().controls.governorateCode.setValue('GIZ');
    click(h.el, 'save');
    const put = h.backend.expectOne((r) => r.method === 'PUT' && r.url === `${URL}/c1`);
    expect(put.request.headers.get('If-Match')).toBe('"2"');
    expect(put.request.body).toEqual(
      jasmine.objectContaining({
        nameEn: 'Nasr City Branch',
        city: 'New Cairo',
        governorateCode: 'GIZ',
        etaBranchCode: 'B12',
        mohLicenseExpiry: '2020-01-01',
      }),
    );
    // The API still requires specialtyIds: sent back unchanged.
    expect(put.request.body.specialtyIds).toEqual(['s2', 's1']);
    put.flush({ ...CENTER, version: 3 });
    await h.fixture.whenStable();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/admin/centers']);
  });

  it('edit: duplicate name goes to the English name field', async () => {
    await render();
    click(h.el, 'save');
    const { body, opts } = problem(409, 'center.duplicate-name');
    h.backend.expectOne((r) => r.method === 'PUT').flush(body, opts);
    await h.fixture.whenStable();
    const error = h.el
      .querySelector('[data-testid="bilingual-en"] [data-testid="input-error"]')
      ?.textContent?.trim();
    expect(error).toBe(h.t('errors.center.duplicate-name'));
  });

  it('edit 412: says someone else changed it, reloads, and retries with the new ETag', async () => {
    await render();
    click(h.el, 'save');
    const put = h.backend.expectOne((r) => r.method === 'PUT' && r.url === `${URL}/c1`);
    expect(put.request.headers.get('If-Match')).toBe('"2"');
    const { body, opts } = problem(412, 'common.precondition-failed');
    put.flush(body, opts);
    await h.fixture.whenStable();
    expect(TestBed.inject(ToastService).toasts()[0].messageKey).toBe(STALE_KEY);

    h.backend
      .expectOne((r) => r.method === 'GET' && r.url === `${URL}/c1`)
      .flush({ ...CENTER, nameEn: 'Renamed', version: 5 }, { headers: { ETag: '"5"' } });
    await h.fixture.whenStable();
    expect(form().value.nameEn).toBe('Renamed');

    click(h.el, 'save');
    const retry = h.backend.expectOne((r) => r.method === 'PUT');
    expect(retry.request.headers.get('If-Match')).toBe('"5"');
    retry.flush({ ...CENTER, version: 6 });
  });
});
