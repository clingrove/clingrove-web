import { DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';

import { click, problem, type } from '../admin/admin-testing';
import { RECEPTIONIST } from '../menu';
import { CENTER_A, CENTER_B, setUpPatients, snapshot } from './patients-testing';
import { ProvisionalDialog } from './provisional-dialog';

const URL = '/api/v1/patients/provisional';

describe('ProvisionalDialog', () => {
  let close: jasmine.Spy;

  async function render(centerIds: string[]) {
    close = jasmine.createSpy('close');
    TestBed.overrideProvider(DialogRef, { useValue: { close } });
    const h = setUpPatients(ProvisionalDialog, { roles: [RECEPTIONIST], centerIds });
    await h.fixture.whenStable();
    return h;
  }

  function fill(el: HTMLElement) {
    type(el, 'nameAr', ' كريم   حسن ');
    type(el, 'mobile', '+20 100 123 4567');
  }

  it('with one center, picks it, hides the select and posts name, mobile and center', async () => {
    const h = await render([CENTER_A]);
    expect(h.el.querySelector('[data-testid="center-select"]')).toBeNull();
    fill(h.el);
    click(h.el, 'save');
    const req = h.backend.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.urlWithParams).toBe(URL);
    expect(req.request.body).toEqual({
      nameAr: 'كريم حسن',
      mobile: '01001234567',
      centerId: CENTER_A,
    });
    req.flush(
      {
        id: 'p9',
        status: 'PROVISIONAL',
        fullNameAr: 'كريم حسن',
        mobile: '+201001234567',
        centerId: CENTER_A,
        version: 0,
      },
      { status: 201, statusText: 'Created' },
    );
    await h.fixture.whenStable();
    expect(close).toHaveBeenCalledWith({ patientId: 'p9', mobile: '01001234567' });
  });

  it('offers only the user’s centers and requires a choice when there are several', async () => {
    const h = await render([CENTER_A, CENTER_B]);
    expect(snapshot(h.el, '[data-testid="center-select"] option')).toEqual([
      'اختر المركز',
      'مركز 1 · aaaaaa',
      'مركز 2 · bbbbbb',
    ]);
    fill(h.el);
    click(h.el, 'save');
    h.backend.expectNone(URL);
    const select = h.el.querySelector<HTMLSelectElement>('[data-testid="center-select"] select')!;
    select.value = CENTER_B;
    select.dispatchEvent(new Event('change'));
    click(h.el, 'save');
    expect(h.backend.expectOne(URL).request.body.centerId).toBe(CENTER_B);
  });

  it('validates the mobile and the Arabic name before sending', async () => {
    const h = await render([CENTER_A]);
    type(h.el, 'mobile', '0123');
    click(h.el, 'save');
    await h.fixture.whenStable();
    h.backend.expectNone(URL);
    expect(snapshot(h.el, '[data-testid="input-error"]')).toEqual([
      h.t('errors.validation.not-blank'),
      h.t('errors.validation.egyptian-mobile'),
    ]);
  });

  it('shows center-inactive on the center select', async () => {
    const h = await render([CENTER_A, CENTER_B]);
    fill(h.el);
    const select = h.el.querySelector<HTMLSelectElement>('[data-testid="center-select"] select')!;
    select.value = CENTER_A;
    select.dispatchEvent(new Event('change'));
    click(h.el, 'save');
    const { body, opts } = problem(422, 'patient.center-inactive');
    h.backend.expectOne(URL).flush(body, opts);
    await h.fixture.whenStable();
    expect(h.el.querySelector('[data-testid="center-select"]')?.textContent).toContain(
      h.t('errors.patient.center-inactive'),
    );
    expect(close).not.toHaveBeenCalled();
  });

  it('cannot save without a center in the token', async () => {
    const h = await render([]);
    expect(h.el.querySelector('[data-testid="no-centers"]')).not.toBeNull();
    expect(h.el.querySelector<HTMLButtonElement>('[data-testid="save"]')?.disabled).toBeTrue();
  });

  it('EN snapshot', async () => {
    const h = await render([CENTER_A, CENTER_B]);
    await h.useLanguage('en');
    expect(snapshot(h.el, 'label')).toEqual([
      'Arabic name',
      'English name (optional)',
      'Mobile',
      'Center',
    ]);
    expect(snapshot(h.el, '[data-testid="center-select"] option')).toEqual([
      'Choose a center',
      'Center 1 · aaaaaa',
      'Center 2 · bbbbbb',
    ]);
    await h.useLanguage('ar');
  });
});
