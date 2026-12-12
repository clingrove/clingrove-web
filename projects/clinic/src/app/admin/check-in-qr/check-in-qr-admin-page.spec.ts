import { TestBed } from '@angular/core/testing';
import { ClgDialogService } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { AdminHarness, problem, setUp, texts } from '../admin-testing';
import { CheckInQrAdminPage } from './check-in-qr-admin-page';

const CENTERS = {
  content: [
    { id: 'c1', nameAr: 'المعادي', nameEn: 'Maadi', active: true },
    { id: 'c2', nameAr: 'الزمالك', nameEn: 'Zamalek', active: false },
  ],
  page: 0,
  size: 100,
  totalElements: 2,
  totalPages: 1,
};
const ROTATE = (id: string) => `/api/v1/admin/patient-settings/centers/${id}/intake-token/rotate`;

describe('CheckInQrAdminPage', () => {
  let h: AdminHarness<CheckInQrAdminPage>;

  async function render() {
    h = setUp(CheckInQrAdminPage);
    h.backend.expectOne((r) => r.url === '/api/v1/admin/centers').flush(CENTERS);
    await h.fixture.whenStable();
  }

  afterEach(() => {
    TestBed.inject(ClgDialogService).closeAll();
    h.backend.verify();
  });

  function confirm() {
    document
      .querySelector<HTMLButtonElement>('.cdk-overlay-container [data-testid="confirm-rotate"]')!
      .click();
  }

  it('rotates a center QR only after confirming, then shows the new version', async () => {
    await render();
    expect(texts(h.el, 'qr-center-row').length).toBe(2);
    h.el.querySelector<HTMLButtonElement>('[data-testid="rotate"]')!.click();
    await h.fixture.whenStable();
    h.backend.expectNone(ROTATE('c1'));
    confirm();
    await h.fixture.whenStable();
    h.backend.expectOne(ROTATE('c1')).flush({
      centerId: 'c1',
      nameAr: 'المعادي',
      nameEn: 'Maadi',
      tokenVersion: 4,
      checkInUrl: 'https://checkin.example/c/abc',
    });
    await h.fixture.whenStable();
    const message = TestBed.inject(TranslocoService).translate('admin.checkInQr.rotated', {
      version: 4,
    });
    expect(message).toContain('4');
    expect(texts(h.el, 'rotated')).toEqual([message]);
  });

  it('cancel does not rotate', async () => {
    await render();
    h.el.querySelector<HTMLButtonElement>('[data-testid="rotate"]')!.click();
    await h.fixture.whenStable();
    TestBed.inject(ClgDialogService).closeAll();
    await h.fixture.whenStable();
    h.backend.expectNone(ROTATE('c1'));
  });

  it('an unknown center explains it under the row', async () => {
    await render();
    h.el.querySelectorAll<HTMLButtonElement>('[data-testid="rotate"]')[1].click();
    await h.fixture.whenStable();
    confirm();
    await h.fixture.whenStable();
    const { body, opts } = problem(404, 'patient.center-not-found');
    h.backend.expectOne(ROTATE('c2')).flush(body, opts);
    await h.fixture.whenStable();
    expect(texts(h.el, 'row-error')).toEqual([h.t('errors.patient.center-not-found')]);
  });
});
