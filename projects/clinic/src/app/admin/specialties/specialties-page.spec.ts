import { TestBed } from '@angular/core/testing';
import { ClgDialogService, ToastService } from '@clingrove/ui';

import { AdminHarness, SPECIALTIES, click, problem, setUp, texts } from '../admin-testing';
import { SpecialtiesPage } from './specialties-page';

const URL = '/api/v1/admin/specialties';

describe('SpecialtiesPage', () => {
  let h: AdminHarness<SpecialtiesPage>;

  async function render() {
    h = setUp(SpecialtiesPage);
    h.backend.expectOne(URL).flush(SPECIALTIES);
    await h.fixture.whenStable();
  }

  afterEach(() => {
    TestBed.inject(ClgDialogService).closeAll();
    h.backend.verify();
  });

  it('lists active and disabled specialties', async () => {
    await render();
    expect(texts(h.el, 'specialty-row').length).toBe(2);
    const toggles = h.el.querySelectorAll<HTMLInputElement>('[data-testid="active-toggle"]');
    expect(toggles[0].checked).toBeTrue();
    expect(toggles[1].checked).toBeFalse();
  });

  it('disable refused with specialty.in-use: explains it under the row, no toast', async () => {
    await render();
    click(h.el, 'active-toggle', 0);
    const { body, opts } = problem(422, 'specialty.in-use');
    h.backend.expectOne(`${URL}/s1/disable`).flush(body, opts);
    await h.fixture.whenStable();
    expect(texts(h.el, 'row-error')).toEqual([h.t('errors.specialty.in-use')]);
    expect(
      h.el.querySelector<HTMLInputElement>('[data-testid="active-toggle"]')?.checked,
    ).toBeTrue();
    expect(TestBed.inject(ToastService).toasts().length).toBe(0);
  });

  it('enables a disabled specialty', async () => {
    await render();
    click(h.el, 'active-toggle', 1);
    h.backend.expectOne(`${URL}/s2/enable`).flush({ ...SPECIALTIES[1], active: true });
    await h.fixture.whenStable();
    const toggles = h.el.querySelectorAll<HTMLInputElement>('[data-testid="active-toggle"]');
    expect(toggles[1].checked).toBeTrue();
  });

  it('"Enable from list" offers only catalog entries not yet enabled', async () => {
    await render();
    click(h.el, 'enable-from-list');
    h.backend.expectOne('/api/v1/admin/reference/specialty-catalog').flush([
      { code: 'DENTISTRY', nameAr: 'طب الأسنان', nameEn: 'Dentistry', sortOrder: 1 },
      { code: 'DERMATOLOGY', nameAr: 'الجلدية', nameEn: 'Dermatology', sortOrder: 2 },
    ]);
    await h.fixture.whenStable();
    const items = [...document.querySelectorAll<HTMLInputElement>('[data-testid="catalog-item"]')];
    expect(items.map((i) => i.value)).toEqual(['DERMATOLOGY']);
  });

  it('"Add custom" needs both names', async () => {
    await render();
    click(h.el, 'add-custom');
    await h.fixture.whenStable();
    document
      .querySelector<HTMLButtonElement>('.cdk-overlay-container [data-testid="save"]')
      ?.click();
    await h.fixture.whenStable();
    h.backend.expectNone((r) => r.method === 'POST');
    const errors = document.querySelectorAll('.cdk-overlay-container [data-testid="input-error"]');
    expect(errors.length).toBe(2);
  });
});
