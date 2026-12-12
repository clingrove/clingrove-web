import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';
import { ClgDialogService, ToastService } from '@clingrove/ui';

import { AdminHarness, problem, setUp, texts } from '../admin-testing';
import { Payer, ReferralSource, SettingsKind } from './patient-settings.models';
import { SettingsListPage } from './settings-list-page';

const BASE = '/api/v1/admin/patient-settings';

const PAYERS: Payer[] = [
  {
    id: 'p1',
    type: 'INSURANCE',
    nameAr: 'مصر للتأمين',
    nameEn: 'Misr Insurance',
    active: true,
    version: 0,
  },
  {
    id: 'p2',
    type: 'CORPORATE',
    nameAr: 'شركة النيل',
    nameEn: 'Nile Co',
    active: false,
    version: 1,
  },
];
const SOURCES: ReferralSource[] = [
  { id: 'r1', nameAr: 'صديق', nameEn: 'Friend', active: true, version: 0 },
];

const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement;

function typeIn(field: string, value: string): void {
  const input = overlay().querySelector<HTMLInputElement>(`input[name="${field}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

describe('SettingsListPage', () => {
  let h: AdminHarness<SettingsListPage>;

  async function render(kind: SettingsKind, list: unknown[], lang: 'ar' | 'en' = 'ar') {
    h = setUp(SettingsListPage);
    TestBed.inject(LanguageService).use(lang, false);
    h.fixture.componentRef.setInput('kind', kind);
    h.fixture.detectChanges();
    h.backend.expectOne(`${BASE}/${kind}`).flush(list);
    await h.fixture.whenStable();
  }

  afterEach(() => {
    TestBed.inject(ClgDialogService).closeAll();
    h.backend.verify();
  });

  it('lists payers with their type, in Arabic', async () => {
    await render('payers', PAYERS);
    expect(texts(h.el, 'entry-name')).toEqual(['مصر للتأمين', 'شركة النيل']);
    expect(texts(h.el, 'payer-type')).toEqual(['تأمين', 'شركة']);
    const toggles = h.el.querySelectorAll<HTMLInputElement>('[data-testid="active-toggle"]');
    expect(toggles[0].checked).toBeTrue();
    expect(toggles[1].checked).toBeFalse();
  });

  it('lists referral sources in English, without a type', async () => {
    await render('referral-sources', SOURCES, 'en');
    expect(texts(h.el, 'entry-name')).toEqual(['Friend']);
    expect(texts(h.el, 'payer-type')).toEqual([]);
    expect(h.el.textContent).toContain('Referral sources');
  });

  it('disables a payer; a refusal puts the switch back and explains it under the row', async () => {
    await render('payers', PAYERS);
    h.el.querySelector<HTMLInputElement>('[data-testid="active-toggle"]')!.click();
    const { body, opts } = problem(404, 'patient.payer-not-found');
    h.backend.expectOne(`${BASE}/payers/p1/disable`).flush(body, opts);
    await h.fixture.whenStable();
    expect(texts(h.el, 'row-error')).toEqual([h.t('errors.patient.payer-not-found')]);
    expect(
      h.el.querySelector<HTMLInputElement>('[data-testid="active-toggle"]')!.checked,
    ).toBeTrue();
    expect(TestBed.inject(ToastService).toasts().length).toBe(0);
  });

  it('enables a referral source', async () => {
    await render('referral-sources', [{ ...SOURCES[0], active: false }]);
    h.el.querySelector<HTMLInputElement>('[data-testid="active-toggle"]')!.click();
    h.backend.expectOne(`${BASE}/referral-sources/r1/enable`).flush(SOURCES[0]);
    await h.fixture.whenStable();
    expect(
      h.el.querySelector<HTMLInputElement>('[data-testid="active-toggle"]')!.checked,
    ).toBeTrue();
  });

  it('"Add payer" needs a type and both names, then posts them', async () => {
    await render('payers', PAYERS);
    h.el.querySelector<HTMLButtonElement>('[data-testid="add"]')!.click();
    await h.fixture.whenStable();
    overlay().querySelector<HTMLButtonElement>('[data-testid="save"]')!.click();
    await h.fixture.whenStable();
    h.backend.expectNone((r) => r.method === 'POST');
    expect(overlay().querySelectorAll('[data-testid="input-error"]').length).toBeGreaterThanOrEqual(
      2,
    );

    const select = overlay().querySelector<HTMLSelectElement>('select[name="type"]')!;
    select.value = 'CORPORATE';
    select.dispatchEvent(new Event('change'));
    typeIn('nameAr', 'شركة الدلتا');
    typeIn('nameEn', 'Delta Co');
    overlay().querySelector<HTMLButtonElement>('[data-testid="save"]')!.click();
    const req = h.backend.expectOne((r) => r.method === 'POST' && r.url === `${BASE}/payers`);
    expect(req.request.body).toEqual({
      type: 'CORPORATE',
      nameAr: 'شركة الدلتا',
      nameEn: 'Delta Co',
    });
    req.flush({
      id: 'p3',
      type: 'CORPORATE',
      nameAr: 'شركة الدلتا',
      nameEn: 'Delta Co',
      active: true,
      version: 0,
    });
    h.backend.expectOne(`${BASE}/payers`).flush(PAYERS);
  });

  it('edit sends If-Match; a taken name is shown on the English name field', async () => {
    await render('referral-sources', SOURCES);
    h.el.querySelector<HTMLButtonElement>('[data-testid="edit"]')!.click();
    h.backend
      .expectOne(`${BASE}/referral-sources/r1`)
      .flush(SOURCES[0], { headers: { ETag: '"0"' } });
    await h.fixture.whenStable();
    typeIn('nameEn', 'Doctor');
    overlay().querySelector<HTMLButtonElement>('[data-testid="save"]')!.click();
    const req = h.backend.expectOne((r) => r.method === 'PUT');
    expect(req.request.headers.get('If-Match')).toBe('"0"');
    expect(req.request.body).toEqual({ nameAr: 'صديق', nameEn: 'Doctor' });
    const { body, opts } = problem(409, 'patient.referral-source-name-taken');
    req.flush(body, opts);
    await h.fixture.whenStable();
    expect(overlay().textContent).toContain(h.t('errors.patient.referral-source-name-taken'));
  });
});
