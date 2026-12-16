import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';

import { AdminHarness, problem, setUp, texts } from '../admin-testing';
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

const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement;

/** Opens the menu of card `index` and returns its items. */
async function openMenu(h: AdminHarness<CentersPage>, index: number): Promise<HTMLElement[]> {
  h.el.querySelectorAll<HTMLButtonElement>('[data-testid="row-actions"]')[index].click();
  await h.fixture.whenStable();
  const menus = overlay().querySelectorAll('[data-testid="row-menu"]');
  return Array.from(menus[menus.length - 1].querySelectorAll<HTMLElement>('[role="menuitem"]'));
}

describe('CentersPage', () => {
  let h: AdminHarness<CentersPage>;

  async function render(lang: 'ar' | 'en' = 'ar') {
    h = setUp(CentersPage);
    TestBed.inject(LanguageService).use(lang, false);
    h.backend.expectOne((r) => r.url === URL).flush(page(CENTERS));
    await h.fixture.whenStable();
  }

  afterEach(() => {
    overlay().innerHTML = '';
    h.backend.verify();
  });

  it('lists centers: the name opens Edit, the menu holds Deactivate or Reactivate', async () => {
    await render('en');
    expect(texts(h.el, 'edit-center')).toEqual(['Maadi', 'Zamalek']);
    expect(h.el.querySelector('[data-testid="edit-center"]')?.getAttribute('href')).toContain('c1');
    expect(texts(h.el, 'specialty-chip')).toEqual(['Dentistry', 'Dentistry']);
    expect(h.el.querySelector('[data-testid="row-actions"]')?.getAttribute('aria-label')).toContain(
      'Maadi',
    );

    const active = await openMenu(h, 0);
    expect(active.map((i) => i.textContent?.trim())).toEqual([h.t('admin.centers.deactivate')]);
    overlay().innerHTML = '';
    const inactive = await openMenu(h, 1);
    expect(inactive.map((i) => i.textContent?.trim())).toEqual([h.t('admin.centers.reactivate')]);
  });

  it('deactivates from the menu; a refusal shows under the card', async () => {
    await render();
    (await openMenu(h, 0))[0].click();
    const { body, opts } = problem(409, 'center.has-active-doctors');
    h.backend.expectOne(`${URL}/c1/deactivate`).flush(body, opts);
    await h.fixture.whenStable();
    expect(texts(h.el, 'row-error')).toEqual([h.t('errors.center.has-active-doctors')]);
  });
});
