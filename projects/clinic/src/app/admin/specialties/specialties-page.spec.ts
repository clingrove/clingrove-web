import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';

import { AdminHarness, SPECIALTIES, setUp, texts } from '../admin-testing';
import { SpecialtiesPage } from './specialties-page';

const URL = '/api/v1/admin/specialties';

describe('SpecialtiesPage', () => {
  let h: AdminHarness<SpecialtiesPage>;

  async function render(lang: 'ar' | 'en') {
    h = setUp(SpecialtiesPage);
    TestBed.inject(LanguageService).use(lang, false);
    h.backend.expectOne(URL).flush(SPECIALTIES);
    await h.fixture.whenStable();
  }

  afterEach(() => h.backend.verify());

  it('AR/RTL: lists names and active status, read only, with the contact note', async () => {
    await render('ar');
    expect(texts(h.el, 'specialty-name')).toEqual(['طب الأسنان', 'تجميل']);
    expect(texts(h.el, 'specialty-other-name')).toEqual(['Dentistry', 'Aesthetics']);
    expect(texts(h.el, 'specialty-status')).toEqual([
      h.t('admin.status.active'),
      h.t('admin.status.inactive'),
    ]);
    expect(texts(h.el, 'contact-note')).toEqual([h.t('admin.contactClingrove')]);
    expect(h.t('admin.contactClingrove')).toContain('كلينغروف');
  });

  it('EN: lists names and active status, read only, with the contact note', async () => {
    await render('en');
    expect(texts(h.el, 'specialty-name')).toEqual(['Dentistry', 'Aesthetics']);
    expect(texts(h.el, 'specialty-status')).toEqual(['Active', 'Inactive']);
    expect(texts(h.el, 'contact-note')).toEqual([
      'To add a specialty or a center, contact Clingrove.',
    ]);
  });

  it('has no enable, custom, rename or toggle actions', async () => {
    await render('en');
    for (const id of ['enable-from-list', 'add-custom', 'rename', 'active-toggle']) {
      expect(h.el.querySelector(`[data-testid="${id}"]`))
        .withContext(id)
        .toBeNull();
    }
    expect(h.el.querySelectorAll('button, input').length).toBe(0);
    h.backend.expectNone((r) => r.method !== 'GET');
  });
});
