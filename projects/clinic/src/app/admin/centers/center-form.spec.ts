import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { ClgCenterForm, ToastService } from '@clingrove/ui';

import { STALE_KEY } from '../admin-errors';
import { Center } from '../admin.models';
import {
  AdminHarness,
  GOVERNORATES,
  SPECIALTIES,
  click,
  problem,
  setUp,
  type,
} from '../admin-testing';
import { cairoToday } from '../validators';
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
  specialties: [{ id: 's2', nameAr: 'تجميل', nameEn: 'Aesthetics', active: false }],
  active: true,
  version: 2,
};

function future(): string {
  const [y, m, d] = cairoToday().split('-');
  return `${Number(y) + 1}-${m}-${d}`;
}

describe('CenterForm', () => {
  let h: AdminHarness<CenterForm>;

  async function render(id?: string) {
    h = setUp(CenterForm);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    if (id) {
      h.fixture.componentRef.setInput('id', id);
    }
    await h.fixture.whenStable();
    h.backend.expectOne(`/api/v1/admin/reference/governorates`).flush(GOVERNORATES);
    h.backend.expectOne(`/api/v1/admin/specialties`).flush(SPECIALTIES);
    if (id) {
      h.backend.expectOne(`${URL}/${id}`).flush(CENTER, { headers: { ETag: '"2"' } });
    }
    await h.fixture.whenStable();
  }

  function form() {
    return h.fixture.debugElement.query(By.directive(ClgCenterForm)).componentInstance
      .form as ClgCenterForm['form'];
  }

  function specialtyBoxes(): HTMLInputElement[] {
    return [...h.el.querySelectorAll<HTMLInputElement>('[data-testid="center-specialty"]')];
  }

  afterEach(() => h.backend.verify());

  it('offers only active specialties when creating', async () => {
    await render();
    expect(specialtyBoxes().map((b) => b.value)).toEqual(['s1']);
  });

  it('create: shows the required, date and specialty errors and sends nothing', async () => {
    await render();
    type(h.el, 'mohLicenseExpiry', '2000-01-01');
    click(h.el, 'save');
    await h.fixture.whenStable();
    h.backend.expectNone((r) => r.method === 'POST');
    const errors = [...h.el.querySelectorAll('[data-testid="input-error"]')].map((e) =>
      e.textContent?.trim(),
    );
    expect(errors).toContain(h.t('errors.validation.not-blank'));
    expect(errors).toContain(h.t('errors.validation.date-in-past'));
    expect(h.el.querySelector('[data-testid="specialties-error"]')?.textContent?.trim()).toBe(
      h.t('errors.center.specialty-required'),
    );
  });

  it('create: sends the center with the chosen specialty ids', async () => {
    await render();
    type(h.el, 'nameAr', 'فرع');
    type(h.el, 'nameEn', 'Branch');
    type(h.el, 'mohLicenseNo', 'MOH-9');
    type(h.el, 'mohLicenseExpiry', future());
    type(h.el, 'city', 'Giza');
    type(h.el, 'address', 'Street 1');
    type(h.el, 'phone', '01001234567');
    form().controls.governorateCode.setValue('GIZ');
    specialtyBoxes()[0].click();
    click(h.el, 'save');
    const post = h.backend.expectOne((r) => r.method === 'POST' && r.url === URL);
    expect(post.request.body.specialtyIds).toEqual(['s1']);
    expect(post.request.body.etaBranchCode).toBeNull();
    post.flush({ ...CENTER, id: 'c9' });
  });

  it('edit: keeps the stored past expiry and an inactive specialty the center already has', async () => {
    await render('c1');
    expect(specialtyBoxes().map((b) => b.value)).toEqual(['s1', 's2']);
    expect(specialtyBoxes()[1].checked).toBeTrue();
    expect(form().valid).toBeTrue();
  });

  it('edit: duplicate name goes to the English name field', async () => {
    await render('c1');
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
    await render('c1');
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
