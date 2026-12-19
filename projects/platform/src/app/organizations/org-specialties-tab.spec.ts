import { TestBed } from '@angular/core/testing';
import { IDEMPOTENCY_KEY_HEADER, STALE_KEY, ToastService } from '@clingrove/ui';

import {
  Harness,
  SPECIALTIES,
  SPECIALTIES_URL,
  click,
  overlay,
  problem,
  setUp,
  tearDown,
  texts,
  type,
} from './org-setup-testing';
import { OrgSpecialtiesTab } from './org-specialties-tab';
import { Language } from '@clingrove/i18n';

describe('OrgSpecialtiesTab', () => {
  let h: Harness<OrgSpecialtiesTab> | undefined;

  async function render(lang: Language = 'ar') {
    const harness = setUp(OrgSpecialtiesTab, { orgId: 'o-1' }, lang);
    h = harness;
    await harness.fixture.whenStable();
    harness.backend.expectOne(SPECIALTIES_URL).flush(SPECIALTIES);
    await harness.fixture.whenStable();
    return harness;
  }

  function toggles(el: HTMLElement): HTMLInputElement[] {
    return [...el.querySelectorAll<HTMLInputElement>('[data-testid="active-toggle"]')];
  }

  afterEach(() => {
    tearDown(h);
    h = undefined;
  });

  it('lists the organization specialties, active and disabled', async () => {
    const { el } = await render();
    expect(texts(el, 'specialty-row').length).toBe(2);
    expect(toggles(el).map((t) => t.checked)).toEqual([true, false]);
  });

  it('disable asks first; Cancel sends nothing and keeps the switch on', async () => {
    const { el, fixture, backend, t } = await render();
    click(el, 'active-toggle', 0);
    await fixture.whenStable();
    expect(texts(overlay(), 'confirm-message')[0]).toContain('طب الأسنان');
    expect(overlay().textContent).toContain(t('organizations.specialties.disableDialog.title'));
    click(overlay(), 'confirm-cancel');
    await fixture.whenStable();
    backend.expectNone(`${SPECIALTIES_URL}/s1/disable`);
    expect(toggles(el)[0].checked).toBeTrue();
  });

  it('disable after the confirm sends the request and shows the new state', async () => {
    const { el, fixture, backend } = await render();
    click(el, 'active-toggle', 0);
    await fixture.whenStable();
    click(overlay(), 'confirm-ok');
    await fixture.whenStable();
    backend
      .expectOne((r) => r.method === 'POST' && r.url === `${SPECIALTIES_URL}/s1/disable`)
      .flush({ ...SPECIALTIES[0], active: false });
    await fixture.whenStable();
    expect(toggles(el)[0].checked).toBeFalse();
  });

  it('enable needs no confirm', async () => {
    const { el, fixture, backend } = await render();
    click(el, 'active-toggle', 1);
    backend.expectOne(`${SPECIALTIES_URL}/s2/enable`).flush({ ...SPECIALTIES[1], active: true });
    await fixture.whenStable();
    expect(overlay().querySelector('[data-testid="confirm-ok"]')).toBeNull();
    expect(toggles(el)[1].checked).toBeTrue();
  });

  for (const lang of ['ar', 'en'] as const) {
    it(`R-6 specialty.in-use: explains it under the row, no toast (${lang})`, async () => {
      const { el, fixture, backend, t } = await render(lang);
      expect(document.documentElement.dir).toBe(lang === 'ar' ? 'rtl' : 'ltr');
      click(el, 'active-toggle', 0);
      await fixture.whenStable();
      click(overlay(), 'confirm-ok');
      await fixture.whenStable();
      const { body, opts } = problem(422, 'specialty.in-use');
      backend.expectOne(`${SPECIALTIES_URL}/s1/disable`).flush(body, opts);
      await fixture.whenStable();
      const message = t('errors.specialty.in-use');
      expect(message).not.toBe('errors.specialty.in-use');
      expect(texts(el, 'row-error')).toEqual([message]);
      expect(toggles(el)[0].checked).toBeTrue();
      expect(TestBed.inject(ToastService).toasts().length).toBe(0);
    });
  }

  it('"Enable from list" offers only catalog entries not yet in the organization', async () => {
    const { el, fixture, backend } = await render();
    click(el, 'enable-from-list');
    backend.expectOne('/api/v1/platform/reference/specialty-catalog').flush([
      { code: 'DENTISTRY', nameAr: 'طب الأسنان', nameEn: 'Dentistry', sortOrder: 1 },
      { code: 'DERMATOLOGY', nameAr: 'الجلدية', nameEn: 'Dermatology', sortOrder: 2 },
    ]);
    await fixture.whenStable();
    const items = [...overlay().querySelectorAll<HTMLInputElement>('[data-testid="catalog-item"]')];
    expect(items.map((i) => i.value)).toEqual(['DERMATOLOGY']);

    items[0].click();
    await fixture.whenStable();
    click(overlay(), 'enable-chosen');
    const post = backend.expectOne((r) => r.method === 'POST' && r.url === SPECIALTIES_URL);
    expect(post.request.body).toEqual({ catalogCode: 'DERMATOLOGY' });
    expect(post.request.headers.get(IDEMPOTENCY_KEY_HEADER)).toBeTruthy();
    post.flush({ ...SPECIALTIES[0], id: 's3', catalogCode: 'DERMATOLOGY' });
    await fixture.whenStable();
    backend.expectOne(SPECIALTIES_URL).flush(SPECIALTIES);
  });

  it('"Add custom" sends an Idempotency-Key, the same one on a retry after a 5xx', async () => {
    const { el, fixture, backend } = await render();
    click(el, 'add-custom');
    await fixture.whenStable();
    type(overlay(), 'nameAr', 'تخصص');
    type(overlay(), 'nameEn', 'Custom one');
    click(overlay(), 'save');
    const first = backend.expectOne((r) => r.method === 'POST');
    const key = first.request.headers.get(IDEMPOTENCY_KEY_HEADER);
    expect(key).toBeTruthy();
    first.flush(null, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();

    click(overlay(), 'save');
    const retry = backend.expectOne((r) => r.method === 'POST');
    expect(retry.request.headers.get(IDEMPOTENCY_KEY_HEADER)).toBe(key);
    retry.flush({ ...SPECIALTIES[0], id: 's9' });
    await fixture.whenStable();
    backend.expectOne(SPECIALTIES_URL).flush(SPECIALTIES);
  });

  it('"Add custom": a duplicate goes to the English name, and the next try gets a new key', async () => {
    const { el, fixture, backend, t } = await render('en');
    click(el, 'add-custom');
    await fixture.whenStable();
    type(overlay(), 'nameAr', 'طب الأسنان');
    type(overlay(), 'nameEn', 'Dentistry');
    click(overlay(), 'save');
    const first = backend.expectOne((r) => r.method === 'POST');
    const { body, opts } = problem(409, 'specialty.duplicate');
    first.flush(body, opts);
    await fixture.whenStable();
    const error = overlay()
      .querySelector('[data-testid="bilingual-en"] [data-testid="input-error"]')
      ?.textContent?.trim();
    expect(error).toBe(t('errors.specialty.duplicate'));

    type(overlay(), 'nameEn', 'Dental care');
    click(overlay(), 'save');
    const retry = backend.expectOne((r) => r.method === 'POST');
    expect(retry.request.headers.get(IDEMPOTENCY_KEY_HEADER)).not.toBe(
      first.request.headers.get(IDEMPOTENCY_KEY_HEADER),
    );
    retry.flush({ ...SPECIALTIES[0], id: 's9' });
    await fixture.whenStable();
    backend.expectOne(SPECIALTIES_URL).flush(SPECIALTIES);
  });

  it('rename 412: says someone else changed it, reloads, and retries with the new ETag', async () => {
    const { el, fixture, backend } = await render();
    click(el, 'rename', 0);
    backend.expectOne(`${SPECIALTIES_URL}/s1`).flush(SPECIALTIES[0], { headers: { ETag: '"0"' } });
    await fixture.whenStable();
    click(overlay(), 'save');
    const put = backend.expectOne((r) => r.method === 'PUT');
    expect(put.request.headers.get('If-Match')).toBe('"0"');
    const { body, opts } = problem(412, 'common.precondition-failed');
    put.flush(body, opts);
    await fixture.whenStable();
    expect(TestBed.inject(ToastService).toasts()[0].messageKey).toBe(STALE_KEY);

    backend
      .expectOne((r) => r.method === 'GET' && r.url === `${SPECIALTIES_URL}/s1`)
      .flush({ ...SPECIALTIES[0], nameEn: 'Dental', version: 4 }, { headers: { ETag: '"4"' } });
    await fixture.whenStable();
    click(overlay(), 'save');
    const retry = backend.expectOne((r) => r.method === 'PUT');
    expect(retry.request.headers.get('If-Match')).toBe('"4"');
    expect(retry.request.body.nameEn).toBe('Dental');
    retry.flush({ ...SPECIALTIES[0], version: 5 });
    await fixture.whenStable();
    backend.expectOne(SPECIALTIES_URL).flush(SPECIALTIES);
  });
});
