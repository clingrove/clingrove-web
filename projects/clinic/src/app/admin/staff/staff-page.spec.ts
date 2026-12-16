import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';
import { ClgDialogService } from '@clingrove/ui';

import { AdminHarness, problem, setUp, texts } from '../admin-testing';
import { Center, Page, StaffDetail, StaffItem } from '../admin.models';
import { IDEMPOTENCY_KEY_HEADER } from '../staff-api';
import { StaffPage } from './staff-page';

const URL = '/api/v1/admin/staff';
const CENTERS_URL = '/api/v1/admin/centers';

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
    specialties: [],
    active,
    version: 0,
  };
}

const CENTERS = [center('c1', 'المعادي', 'Maadi'), center('c2', 'الزمالك', 'Zamalek', false)];

const STAFF: StaffItem[] = [
  {
    id: 'u1',
    fullNameAr: 'سارة محمود',
    fullNameEn: 'Sara Mahmoud',
    centerIds: ['c1', 'c2'],
    active: true,
    loginStatus: 'INVITED',
  },
  {
    id: 'u2',
    fullNameAr: 'منى علي',
    fullNameEn: 'Mona Ali',
    centerIds: ['c1'],
    active: false,
    loginStatus: 'DISABLED',
  },
];

const DETAIL: StaffDetail = {
  ...STAFF[0],
  email: 'sara@nile.example',
  mobile: '+201001234567',
  version: 2,
};

function page<T>(content: T[]): Page<T> {
  return { content, page: 0, size: 20, totalElements: content.length, totalPages: 1 };
}

const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement;

function inOverlay(testId: string): HTMLElement {
  const el = overlay().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  if (!el) {
    throw new Error(`no ${testId}`);
  }
  return el;
}

function typeIn(field: string, value: string): void {
  const input = overlay().querySelector<HTMLInputElement>(`input[name="${field}"]`);
  if (!input) {
    throw new Error(`no input ${field}`);
  }
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

/** Opens the row menu of row `index` and returns its items' test ids and texts. */
async function openRowMenu(h: AdminHarness<StaffPage>, index: number) {
  h.el.querySelectorAll<HTMLButtonElement>('[data-testid="row-actions"]')[index].click();
  await h.fixture.whenStable();
  // The menu just opened is the last one (an earlier one may still be leaving).
  const menus = overlay().querySelectorAll('[data-testid="row-menu"]');
  const menu = menus[menus.length - 1];
  return Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'));
}

describe('StaffPage', () => {
  let h: AdminHarness<StaffPage>;

  async function render(lang: 'ar' | 'en' = 'ar') {
    h = setUp(StaffPage);
    TestBed.inject(LanguageService).use(lang, false);
    h.backend.expectOne((r) => r.url === CENTERS_URL).flush(page(CENTERS));
    h.backend.expectOne((r) => r.url === URL).flush(page(STAFF));
    await h.fixture.whenStable();
  }

  afterEach(() => {
    TestBed.inject(ClgDialogService).closeAll();
    h.backend.verify();
  });

  it('lists receptionists with center names in Arabic', async () => {
    await render();
    expect(texts(h.el, 'staff-name')).toEqual(['سارة محمود', 'منى علي']);
    expect(texts(h.el, 'staff-centers')[0]).toBe('المعادي، الزمالك');
    // The name opens Edit; an inactive receptionist can only be reactivated.
    expect(texts(h.el, 'edit-staff').length).toBe(1);
    const active = await openRowMenu(h, 0);
    expect(active.map((i) => i.dataset['testid'])).toEqual([
      'staff-centers-button',
      'resend-invite',
      'toggle-staff',
    ]);
    expect(active[2].textContent?.trim()).toBe(h.t('admin.staff.deactivate'));
    TestBed.inject(ClgDialogService).closeAll();
    overlay().innerHTML = '';
    const inactive = await openRowMenu(h, 1);
    expect(inactive.map((i) => i.textContent?.trim())).toEqual([h.t('admin.staff.reactivate')]);
    overlay().innerHTML = '';
  });

  it('shows English names and labels in English', async () => {
    await render('en');
    expect(texts(h.el, 'staff-name')).toEqual(['Sara Mahmoud', 'Mona Ali']);
    expect(texts(h.el, 'staff-centers')[0]).toBe('Maadi, Zamalek');
    expect(h.el.textContent).toContain('New receptionist');
  });

  it('creates a receptionist with an Idempotency-Key; needs at least one center', async () => {
    await render();
    h.el.querySelector<HTMLButtonElement>('[data-testid="new-staff"]')!.click();
    await h.fixture.whenStable();
    // Only active centers are offered.
    const options = [
      ...overlay().querySelectorAll<HTMLInputElement>('[data-testid="center-option"]'),
    ];
    expect(options.map((o) => o.value)).toEqual(['c1']);

    typeIn('fullNameAr', 'هدى سمير');
    typeIn('fullNameEn', 'Hoda Samir');
    typeIn('email', 'Hoda@Nile.example');
    typeIn('mobile', '01001234567');
    inOverlay('save').click();
    await h.fixture.whenStable();
    h.backend.expectNone((r) => r.method === 'POST');
    expect(inOverlay('centers-error').textContent?.trim()).toBe(
      h.t('errors.staff.center-required'),
    );

    options[0].click();
    inOverlay('save').click();
    const req = h.backend.expectOne((r) => r.method === 'POST' && r.url === URL);
    expect(req.request.headers.get(IDEMPOTENCY_KEY_HEADER)).toBeTruthy();
    expect(req.request.body).toEqual({
      fullNameAr: 'هدى سمير',
      fullNameEn: 'Hoda Samir',
      email: 'hoda@nile.example',
      mobile: '01001234567',
      centerIds: ['c1'],
    });
    req.flush({ id: 'u3' }, { status: 201, statusText: 'Created' });
    h.backend.expectOne((r) => r.url === URL && r.method === 'GET').flush(page(STAFF));
  });

  it('edit reads the receptionist, keeps the email read-only and sends If-Match', async () => {
    await render();
    h.el.querySelector<HTMLButtonElement>('[data-testid="edit-staff"]')!.click();
    h.backend.expectOne(`${URL}/u1`).flush(DETAIL, { headers: { ETag: '"2"' } });
    await h.fixture.whenStable();
    const email = overlay().querySelector<HTMLInputElement>('input[name="email"]')!;
    expect(email.disabled).toBeTrue();
    typeIn('fullNameEn', 'Sara M.');
    inOverlay('save').click();
    const req = h.backend.expectOne((r) => r.method === 'PUT' && r.url === `${URL}/u1`);
    expect(req.request.headers.get('If-Match')).toBe('"2"');
    expect(req.request.body.fullNameEn).toBe('Sara M.');
    expect(req.request.body.email).toBeUndefined();
    req.flush(DETAIL);
    h.backend.expectOne((r) => r.url === URL && r.method === 'GET').flush(page(STAFF));
  });

  it('deactivates after confirming', async () => {
    await render();
    await openRowMenu(h, 0);
    inOverlay('toggle-staff').click();
    await h.fixture.whenStable();
    inOverlay('confirm-deactivate').click();
    await h.fixture.whenStable();
    h.backend
      .expectOne(`${URL}/u1/deactivate`)
      .flush({ ...DETAIL, active: false, loginStatus: 'DISABLED' });
    await h.fixture.whenStable();
    const items = await openRowMenu(h, 0);
    expect(items.map((i) => i.textContent?.trim())).toEqual([h.t('admin.staff.reactivate')]);
    overlay().innerHTML = '';
  });

  it('resend invite refused for an inactive receptionist: the reason under the row', async () => {
    await render();
    await openRowMenu(h, 0);
    inOverlay('resend-invite').click();
    const { body, opts } = problem(422, 'staff.inactive');
    h.backend.expectOne(`${URL}/u1/resend-invite`).flush(body, opts);
    await h.fixture.whenStable();
    expect(texts(h.el, 'row-error')).toEqual([h.t('errors.staff.inactive')]);
  });
});
