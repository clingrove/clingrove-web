import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { Language } from '@clingrove/i18n';
import { ClgCenterForm, IDEMPOTENCY_KEY_HEADER, STALE_KEY, ToastService } from '@clingrove/ui';

import { OrgCenterPage } from './org-center-page';
import {
  CENTER,
  CENTERS_URL,
  GOVERNORATES,
  GOVERNORATES_URL,
  Harness,
  SPECIALTIES,
  SPECIALTIES_URL,
  click,
  problem,
  setUp,
  tearDown,
  type,
} from './org-setup-testing';

describe('OrgCenterPage', () => {
  let h: Harness<OrgCenterPage> | undefined;
  let navigate: jasmine.Spy;

  async function render(centerId?: string, lang: Language = 'ar') {
    const inputs: Record<string, unknown> = { orgId: 'o-1' };
    if (centerId) {
      inputs['centerId'] = centerId;
    }
    const harness = setUp(OrgCenterPage, inputs, lang);
    h = harness;
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    await harness.fixture.whenStable();
    harness.backend.expectOne(GOVERNORATES_URL).flush(GOVERNORATES);
    harness.backend.expectOne(SPECIALTIES_URL).flush(SPECIALTIES);
    if (centerId) {
      harness.backend
        .expectOne(`${CENTERS_URL}/${centerId}`)
        .flush(CENTER, { headers: { ETag: '"2"' } });
    }
    await harness.fixture.whenStable();
    return harness;
  }

  function form(harness: Harness<OrgCenterPage>) {
    return harness.fixture.debugElement.query(By.directive(ClgCenterForm))
      .componentInstance as ClgCenterForm;
  }

  function fill(harness: Harness<OrgCenterPage>) {
    const { el } = harness;
    type(el, 'nameAr', 'فرع');
    type(el, 'nameEn', 'Branch');
    type(el, 'mohLicenseNo', 'MOH-9');
    type(el, 'mohLicenseExpiry', '2099-01-01');
    type(el, 'city', 'Giza');
    type(el, 'address', 'Street 1');
    type(el, 'phone', '01001234567');
    form(harness).form.controls.governorateCode.setValue('GIZ');
    el.querySelector<HTMLInputElement>('[data-testid="center-specialty"]')!.click();
  }

  afterEach(() => {
    tearDown(h);
    h = undefined;
  });

  it('create: sends an Idempotency-Key, keeps it on a 5xx retry, then goes back to the Centers tab', async () => {
    const harness = await render();
    fill(harness);
    click(harness.el, 'save');
    const first = harness.backend.expectOne((r) => r.method === 'POST' && r.url === CENTERS_URL);
    const key = first.request.headers.get(IDEMPOTENCY_KEY_HEADER);
    expect(key).toBeTruthy();
    expect(first.request.body.specialtyIds).toEqual(['s1']);
    first.flush(null, { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();

    click(harness.el, 'save');
    const retry = harness.backend.expectOne((r) => r.method === 'POST');
    expect(retry.request.headers.get(IDEMPOTENCY_KEY_HEADER)).toBe(key);
    retry.flush({ ...CENTER, id: 'c9' });
    await harness.fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/organizations', 'o-1'], {
      queryParams: { tab: 'centers' },
    });
  });

  for (const lang of ['ar', 'en'] as const) {
    it(`create: center.duplicate-name goes to the English name field (${lang})`, async () => {
      const harness = await render(undefined, lang);
      fill(harness);
      click(harness.el, 'save');
      const { body, opts } = problem(409, 'center.duplicate-name');
      harness.backend.expectOne((r) => r.method === 'POST').flush(body, opts);
      await harness.fixture.whenStable();
      const error = harness.el
        .querySelector('[data-testid="bilingual-en"] [data-testid="input-error"]')
        ?.textContent?.trim();
      expect(error).toBe(harness.t('errors.center.duplicate-name'));
      expect(navigate).not.toHaveBeenCalled();
    });
  }

  it('edit: center.specialty-in-use is shown under the specialties', async () => {
    const harness = await render('c1');
    click(harness.el, 'save');
    const { body, opts } = problem(422, 'center.specialty-in-use');
    harness.backend.expectOne((r) => r.method === 'PUT').flush(body, opts);
    await harness.fixture.whenStable();
    expect(harness.el.querySelector('[data-testid="specialties-error"]')?.textContent?.trim()).toBe(
      harness.t('errors.center.specialty-in-use'),
    );
  });

  it('edit 412: says someone else changed it, reloads, and retries with the new ETag', async () => {
    const harness = await render('c1');
    click(harness.el, 'save');
    const put = harness.backend.expectOne(
      (r) => r.method === 'PUT' && r.url === `${CENTERS_URL}/c1`,
    );
    expect(put.request.headers.get('If-Match')).toBe('"2"');
    expect(put.request.headers.has(IDEMPOTENCY_KEY_HEADER)).toBeFalse();
    const { body, opts } = problem(412, 'common.precondition-failed');
    put.flush(body, opts);
    await harness.fixture.whenStable();
    expect(TestBed.inject(ToastService).toasts()[0].messageKey).toBe(STALE_KEY);

    harness.backend
      .expectOne((r) => r.method === 'GET' && r.url === `${CENTERS_URL}/c1`)
      .flush({ ...CENTER, nameEn: 'Renamed', version: 5 }, { headers: { ETag: '"5"' } });
    await harness.fixture.whenStable();
    expect(form(harness).form.value.nameEn).toBe('Renamed');

    click(harness.el, 'save');
    const retry = harness.backend.expectOne((r) => r.method === 'PUT');
    expect(retry.request.headers.get('If-Match')).toBe('"5"');
    retry.flush({ ...CENTER, version: 6 });
    await harness.fixture.whenStable();
    expect(navigate).toHaveBeenCalled();
  });
});
