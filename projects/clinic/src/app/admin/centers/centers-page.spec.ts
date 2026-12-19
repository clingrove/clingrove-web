import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';

import { AdminHarness, setUp, texts } from '../admin-testing';
import { Center, Page } from '../admin.models';
import { CentersPage } from './centers-page';

const URL = '/api/v1/admin/centers';

function center(id: string, nameAr: string, nameEn: string, active = true): Center {
  return {
    id,
    nameAr,
    nameEn,
    mohLicenseNo: '1',
    mohLicenseExpiry: '2030-01-01',
    licenseExpired: false,
    etaBranchCode: null,
    governorate: { code: 'CAI', nameAr: 'القاهرة', nameEn: 'Cairo' },
    city: 'Cairo',
    address: 'x',
    phone: '0223456789',
    specialties: [{ id: 's1', nameAr: 'طب الأسنان', nameEn: 'Dentistry', active: true }],
    active,
    version: 0,
  };
}

const CENTERS = [center('c1', 'المعادي', 'Maadi'), center('c2', 'الزمالك', 'Zamalek', false)];

function page(content: Center[]): Page<Center> {
  return { content, page: 0, size: 20, totalElements: content.length, totalPages: 1 };
}

describe('CentersPage', () => {
  let h: AdminHarness<CentersPage>;

  async function render(lang: 'ar' | 'en' = 'ar') {
    h = setUp(CentersPage);
    TestBed.inject(LanguageService).use(lang, false);
    h.backend.expectOne((r) => r.url === URL).flush(page(CENTERS));
    await h.fixture.whenStable();
  }

  afterEach(() => h.backend.verify());

  it('EN: lists centers; the name opens Edit; specialties as chips', async () => {
    await render('en');
    expect(texts(h.el, 'edit-center')).toEqual(['Maadi', 'Zamalek']);
    expect(h.el.querySelector('[data-testid="edit-center"]')?.getAttribute('href')).toContain('c1');
    expect(texts(h.el, 'specialty-chip')).toEqual(['Dentistry', 'Dentistry']);
    expect(texts(h.el, 'center-status')).toEqual(['Active', 'Inactive']);
    expect(texts(h.el, 'contact-note')).toEqual([
      'To add a specialty or a center, contact Clingrove.',
    ]);
  });

  it('AR/RTL: Arabic names and the contact note', async () => {
    await render('ar');
    expect(texts(h.el, 'edit-center')).toEqual(['المعادي', 'الزمالك']);
    expect(texts(h.el, 'specialty-chip')).toEqual(['طب الأسنان', 'طب الأسنان']);
    expect(texts(h.el, 'contact-note')).toEqual([h.t('admin.contactClingrove')]);
  });

  it('has no New center, Deactivate or Reactivate', async () => {
    await render('en');
    for (const id of ['new-center', 'row-actions', 'row-menu', 'toggle-center']) {
      expect(h.el.querySelector(`[data-testid="${id}"]`))
        .withContext(id)
        .toBeNull();
    }
    expect(h.el.querySelector('a[href$="/new"]')).toBeNull();
    expect(h.el.textContent).not.toContain('New center');
    expect(h.el.textContent).not.toContain('Deactivate');
  });
});
