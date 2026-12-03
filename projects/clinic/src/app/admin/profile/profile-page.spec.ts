import { TestBed } from '@angular/core/testing';
import { ToastService } from '@clingrove/ui';

import { AdminHarness, GOVERNORATES, PROFILE, click, problem, setUp, type } from '../admin-testing';
import { STALE_KEY } from '../admin-errors';
import { ProfilePage } from './profile-page';

const URL = '/api/v1/admin/organization';

describe('ProfilePage', () => {
  let h: AdminHarness<ProfilePage>;

  async function render() {
    h = setUp(ProfilePage);
    h.backend.expectOne(URL).flush(PROFILE, { headers: { ETag: '"3"' } });
    h.backend.expectOne('/api/v1/admin/reference/governorates').flush(GOVERNORATES);
    await h.fixture.whenStable();
  }

  afterEach(() => h.backend.verify());

  it('shows CR, plan and status read-only and the phones in national form', async () => {
    await render();
    const readOnly = h.el.querySelector('[data-testid="read-only"]')?.textContent ?? '';
    expect(readOnly).toContain('12345');
    expect(readOnly).toContain(h.t('admin.plan.BASIC'));
    expect(h.el.querySelector('input[name="commercialRegistrationNo"]')).toBeNull();
    expect(h.fixture.componentInstance.form.value.phone).toBe('0223456789');
    expect(h.fixture.componentInstance.form.value.representative?.mobile).toBe('01001234567');
  });

  it('does not send an invalid form and shows the field errors', async () => {
    await render();
    type(h.el, 'legalNameEn', '');
    type(h.el, 'taxRegistrationNo', '12345');
    type(h.el, 'representative.mobile', '0223456789');
    type(h.el, 'facilityLicenseExpiry', '2000-01-01');
    click(h.el, 'save');
    await h.fixture.whenStable();
    h.backend.expectNone(URL);
    const errors = [...h.el.querySelectorAll('[data-testid="input-error"]')].map((e) =>
      e.textContent?.trim(),
    );
    expect(errors).toContain(h.t('errors.validation.not-blank'));
    expect(errors).toContain(h.t('errors.validation.tax-number'));
    expect(errors).toContain(h.t('errors.validation.egyptian-mobile'));
    expect(errors).toContain(h.t('errors.validation.date-in-past'));
  });

  it('sends If-Match with the ETag and keeps the new one', async () => {
    await render();
    type(h.el, 'city', 'Heliopolis');
    click(h.el, 'save');
    const put = h.backend.expectOne((r) => r.method === 'PUT' && r.url === URL);
    expect(put.request.headers.get('If-Match')).toBe('"3"');
    expect(put.request.body.city).toBe('Heliopolis');
    expect(put.request.body.commercialRegistrationNo).toBeUndefined();
    put.flush({ ...PROFILE, city: 'Heliopolis', version: 4 }, { headers: { ETag: '"4"' } });
    await h.fixture.whenStable();

    click(h.el, 'save');
    const again = h.backend.expectOne((r) => r.method === 'PUT');
    expect(again.request.headers.get('If-Match')).toBe('"4"');
    again.flush({ ...PROFILE, version: 5 });
  });

  it('412: says someone else changed it and reloads the profile', async () => {
    await render();
    type(h.el, 'city', 'Mine');
    click(h.el, 'save');
    const { body, opts } = problem(412, 'common.precondition-failed');
    h.backend.expectOne((r) => r.method === 'PUT').flush(body, opts);
    await h.fixture.whenStable();

    const toasts = TestBed.inject(ToastService).toasts();
    expect(toasts.length).toBe(1);
    expect(toasts[0].messageKey).toBe(STALE_KEY);

    h.backend
      .expectOne((r) => r.method === 'GET' && r.url === URL)
      .flush({ ...PROFILE, city: 'Theirs', version: 7 }, { headers: { ETag: '"7"' } });
    await h.fixture.whenStable();
    expect(h.fixture.componentInstance.form.value.city).toBe('Theirs');

    click(h.el, 'save');
    const retry = h.backend.expectOne((r) => r.method === 'PUT');
    expect(retry.request.headers.get('If-Match')).toBe('"7"');
    retry.flush({ ...PROFILE, version: 8 });
  });
});
