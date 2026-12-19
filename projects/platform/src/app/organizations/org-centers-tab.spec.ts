import { TestBed } from '@angular/core/testing';
import { Language } from '@clingrove/i18n';
import { ToastService } from '@clingrove/ui';

import { OrgCentersTab } from './org-centers-tab';
import {
  CENTER,
  CENTERS_URL,
  Harness,
  click,
  overlay,
  page,
  problem,
  setUp,
  tearDown,
  texts,
} from './org-setup-testing';

const INACTIVE = { ...CENTER, id: 'c2', nameEn: 'Giza', nameAr: 'فرع الجيزة', active: false };

describe('OrgCentersTab', () => {
  let h: Harness<OrgCentersTab> | undefined;

  async function render(lang: Language = 'ar') {
    const harness = setUp(OrgCentersTab, { orgId: 'o-1' }, lang);
    h = harness;
    await harness.fixture.whenStable();
    const list = harness.backend.expectOne((r) => r.url === CENTERS_URL);
    expect(list.request.params.get('page')).toBe('0');
    list.flush(page([CENTER, INACTIVE]));
    await harness.fixture.whenStable();
    return harness;
  }

  afterEach(() => {
    tearDown(h);
    h = undefined;
  });

  it('lists the centers with status, specialties and links to new and edit', async () => {
    const { el, t } = await render();
    expect(texts(el, 'center-row').length).toBe(2);
    expect(texts(el, 'center-status')).toEqual([
      t('common.status.active'),
      t('common.status.inactive'),
    ]);
    expect(texts(el, 'specialty-chip')[0]).toBe('طب الأسنان');
    expect(el.querySelector('[data-testid="new-center"]')?.getAttribute('href')).toBe(
      '/centers/new',
    );
    expect(el.querySelector('[data-testid="edit-center"]')?.getAttribute('href')).toBe(
      '/centers/c1',
    );
    expect(texts(el, 'toggle-center')).toEqual([
      t('organizations.centers.deactivate'),
      t('organizations.centers.reactivate'),
    ]);
  });

  it('deactivate asks first; Cancel sends nothing', async () => {
    const { el, fixture, backend } = await render();
    click(el, 'toggle-center', 0);
    await fixture.whenStable();
    expect(texts(overlay(), 'confirm-message')[0]).toContain('فرع مدينة نصر');
    click(overlay(), 'confirm-cancel');
    await fixture.whenStable();
    backend.expectNone(`${CENTERS_URL}/c1/deactivate`);
  });

  it('deactivate after the confirm updates the card', async () => {
    const { el, fixture, backend, t } = await render();
    click(el, 'toggle-center', 0);
    await fixture.whenStable();
    click(overlay(), 'confirm-ok');
    backend
      .expectOne((r) => r.method === 'POST' && r.url === `${CENTERS_URL}/c1/deactivate`)
      .flush({ ...CENTER, active: false });
    await fixture.whenStable();
    expect(texts(el, 'center-status')[0]).toBe(t('common.status.inactive'));
  });

  it('reactivate needs no confirm', async () => {
    const { el, fixture, backend, t } = await render();
    click(el, 'toggle-center', 1);
    backend.expectOne(`${CENTERS_URL}/c2/reactivate`).flush({ ...INACTIVE, active: true });
    await fixture.whenStable();
    expect(overlay().querySelector('[data-testid="confirm-ok"]')).toBeNull();
    expect(texts(el, 'center-status')[1]).toBe(t('common.status.active'));
  });

  for (const lang of ['ar', 'en'] as const) {
    it(`R-5 center.has-active-doctors: explains it under the card, no toast (${lang})`, async () => {
      const { el, fixture, backend, t } = await render(lang);
      expect(document.documentElement.dir).toBe(lang === 'ar' ? 'rtl' : 'ltr');
      click(el, 'toggle-center', 0);
      await fixture.whenStable();
      click(overlay(), 'confirm-ok');
      const { body, opts } = problem(422, 'center.has-active-doctors');
      backend.expectOne(`${CENTERS_URL}/c1/deactivate`).flush(body, opts);
      await fixture.whenStable();
      const message = t('errors.center.has-active-doctors');
      expect(message).not.toBe('errors.center.has-active-doctors');
      expect(texts(el, 'row-error')).toEqual([message]);
      expect(texts(el, 'center-status')[0]).toBe(t('common.status.active'));
      expect(TestBed.inject(ToastService).toasts().length).toBe(0);
    });
  }
});
