import { TestBed } from '@angular/core/testing';
import { ClgDialogService } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';
import { Router } from '@angular/router';
import { of } from 'rxjs';

import { click, problem, type } from '../admin/admin-testing';
import { DOCTOR, RECEPTIONIST } from '../menu';
import { PatientsPage, PatientSearchValues, searchRequest } from './patients-page';
import { INACTIVE, PROVISIONAL, REGISTERED, setUpPatients, snapshot } from './patients-testing';
import { PatientSummary } from './patients.models';
import { RegisterHandoff } from './register/register-handoff';

const URL = '/api/v1/patients/search';
const EMPTY: PatientSearchValues = {
  nationalId: '',
  passportNumber: '',
  nationality: '',
  mrn: '',
  mobile: '',
  name: '',
  dateOfBirth: '',
};

describe('searchRequest', () => {
  it('sends exactly one key per kind, tidied', () => {
    expect(searchRequest('nationalId', { ...EMPTY, nationalId: ' ٢٩٠٠١١٥٠١٠١٢٣٤ ' })).toEqual({
      nationalId: '29001150101234',
    });
    expect(searchRequest('mobile', { ...EMPTY, mobile: '+20 100 123 4567' })).toEqual({
      mobile: '01001234567',
    });
    expect(searchRequest('mrn', { ...EMPTY, mrn: '0000123-0' })).toEqual({ mrn: '0000123-0' });
    expect(
      searchRequest('passport', { ...EMPTY, passportNumber: 'p 123456', nationality: 'sd' }),
    ).toEqual({ passportNumber: 'P123456', nationality: 'SD' });
    expect(searchRequest('name', { ...EMPTY, name: ' منى   أحمد ' })).toEqual({
      nameAr: 'منى أحمد',
    });
    expect(searchRequest('name', { ...EMPTY, name: 'منى', dateOfBirth: '1990-01-15' })).toEqual({
      nameAr: 'منى',
      dateOfBirth: '1990-01-15',
    });
  });

  it('sends a name with Arabic letters as nameAr, any other name as nameEn, dateOfBirth optional', () => {
    expect(searchRequest('name', { ...EMPTY, name: '  Mona   Ahmed ' })).toEqual({
      nameEn: 'Mona Ahmed',
    });
    expect(searchRequest('name', { ...EMPTY, name: 'Mona', dateOfBirth: '1990-01-15' })).toEqual({
      nameEn: 'Mona',
      dateOfBirth: '1990-01-15',
    });
    // One Arabic letter is enough; Arabic-Indic digits alone are not letters.
    expect(searchRequest('name', { ...EMPTY, name: 'Mona منى' })).toEqual({ nameAr: 'Mona منى' });
    expect(searchRequest('name', { ...EMPTY, name: '١٢٣' })).toEqual({ nameEn: '١٢٣' });
  });

  it('is null while the chosen field is empty, whatever the other fields hold', () => {
    expect(searchRequest('nationalId', { ...EMPTY, mobile: '01001234567' })).toBeNull();
    expect(searchRequest('name', { ...EMPTY, dateOfBirth: '1990-01-15' })).toBeNull();
  });
});

describe('PatientsPage', () => {
  type Harness = ReturnType<typeof setUpPatients<PatientsPage>>;

  function pageOf(content: PatientSummary[], totalElements = content.length, totalPages = 1) {
    return { content, totalElements, totalPages };
  }

  /** Opens the page; the default list (the user's centers) is answered with `list`. */
  async function render(roles: string[] = [RECEPTIONIST], list = pageOf([])) {
    const h = setUpPatients(PatientsPage, { roles, centerIds: ['c1'] });
    await h.fixture.whenStable();
    h.backend.expectOne(URL).flush(list);
    await h.fixture.whenStable();
    return h;
  }

  async function searchByNationalId(h: Harness) {
    type(h.el, 'nationalId', '29001150101234');
    click(h.el, 'search');
    const req = h.backend.expectOne(URL);
    req.flush(pageOf([REGISTERED, PROVISIONAL, INACTIVE]));
    await h.fixture.whenStable();
    return req;
  }

  async function chooseKind(h: Harness, kind: string) {
    const select = h.el.querySelector<HTMLSelectElement>('[data-testid="search-kind"] select')!;
    select.value = kind;
    select.dispatchEvent(new Event('change'));
    await h.fixture.whenStable();
  }

  function text(h: Harness, testId: string): string {
    return (h.el.querySelector(`[data-testid="${testId}"]`)?.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  it('searches in a POST body, never in the URL or browser storage', async () => {
    const h = await render();
    const storage = { local: localStorage.length, session: sessionStorage.length };
    type(h.el, 'nationalId', '29001150101234');
    click(h.el, 'search');
    const req = h.backend.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ nationalId: '29001150101234', page: 0, size: 20 });
    expect(req.request.urlWithParams).toBe(URL);
    req.flush(pageOf([]));
    await h.fixture.whenStable();
    expect(location.href).not.toContain('29001150101234');
    expect(localStorage.length).toBe(storage.local);
    expect(sessionStorage.length).toBe(storage.session);
    expect(h.el.querySelector('[data-testid="no-results"]')).not.toBeNull();
    h.backend.verify();
  });

  it('uses a role-neutral eyebrow (doctors use this page too)', async () => {
    const h = await render();
    const eyebrow = h.el.querySelector('[data-testid="page-header-eyebrow"]')?.textContent ?? '';
    expect(eyebrow).not.toContain('patients.');
    expect(eyebrow.trim()).toBe(TestBed.inject(TranslocoService).translate('patients.listEyebrow'));
  });

  it('asks for a value instead of sending an empty search', async () => {
    const h = await render();
    click(h.el, 'search');
    await h.fixture.whenStable();
    h.backend.expectNone(URL);
    expect(h.el.querySelector('[data-testid="search-hint"]')?.textContent?.trim()).toBe(
      h.t('patients.search.empty'),
    );
  });

  it('shows a server code on the field it belongs to', async () => {
    const h = await render();
    type(h.el, 'nationalId', '123');
    click(h.el, 'search');
    const { body, opts } = problem(422, 'patient.national-id-invalid');
    h.backend.expectOne(URL).flush(body, opts);
    await h.fixture.whenStable();
    expect(h.el.querySelector('[data-testid="input-error"]')?.textContent?.trim()).toBe(
      h.t('errors.patient.national-id-invalid'),
    );
  });

  it('AR / RTL snapshot: headers, names and status badges', async () => {
    const h = await render();
    await searchByNationalId(h);
    expect(document.documentElement.dir).toBe('rtl');
    expect(snapshot(h.el, 'th')).toEqual([
      'الاسم',
      'رقم الملف',
      'الرقم القومي / الجواز',
      'الموبايل',
      'تاريخ الميلاد',
      'الحالة',
    ]);
    expect(snapshot(h.el, '[data-testid="patient-name"]')).toEqual([
      'منى أحمد علي Mona Ahmed Ali',
      'كريم حسن Karim Hassan',
      'منى أحمد علي Mona Ahmed Ali',
    ]);
    expect(snapshot(h.el, '[data-testid="status-badge"]')).toEqual(['مسجّل', 'مبدئي', 'غير نشط']);
    expect(
      [...h.el.querySelectorAll('[data-testid="status-badge"]')].map((b) =>
        b.getAttribute('data-tone'),
      ),
    ).toEqual(['success', 'warning', 'neutral']);
    expect(snapshot(h.el, '[data-testid="patient-identity"]')).toEqual([
      '2900115*****34',
      '—',
      '2900115*****34',
    ]);
    expect(h.el.querySelector('[data-testid="new-provisional"]')?.textContent?.trim()).toBe(
      'مريض مبدئي جديد',
    );
  });

  it('EN snapshot: headers, names and status badges', async () => {
    const h = await render();
    await h.useLanguage('en');
    await searchByNationalId(h);
    expect(document.documentElement.dir).toBe('ltr');
    expect(snapshot(h.el, 'th')).toEqual([
      'Name',
      'MRN',
      'ID / passport',
      'Mobile',
      'Date of birth',
      'Status',
    ]);
    expect(snapshot(h.el, '[data-testid="patient-name"]')).toEqual([
      'Mona Ahmed Ali منى أحمد علي',
      'Karim Hassan كريم حسن',
      'Mona Ahmed Ali منى أحمد علي',
    ]);
    expect(snapshot(h.el, '[data-testid="status-badge"]')).toEqual([
      'Registered',
      'Provisional',
      'Inactive',
    ]);
    await h.useLanguage('ar');
  });

  it('doctors search but cannot add a Provisional patient', async () => {
    const h = await render([DOCTOR]);
    expect(h.el.querySelector('[data-testid="new-provisional"]')).toBeNull();
    await searchByNationalId(h);
    expect(snapshot(h.el, '[data-testid="status-badge"]').length).toBe(3);
  });

  it('after a New provisional, searches by its mobile to show it with its badge', async () => {
    const h = await render();
    const dialogs = TestBed.inject(ClgDialogService);
    spyOn(dialogs, 'open').and.returnValue({
      closed: of({ patientId: 'p2', mobile: '01001234567' }),
    } as never);
    click(h.el, 'new-provisional');
    const req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({ mobile: '01001234567', page: 0, size: 20 });
    req.flush(pageOf([PROVISIONAL]));
    await h.fixture.whenStable();
    expect(snapshot(h.el, '[data-testid="status-badge"]')).toEqual([
      h.t('patients.status.PROVISIONAL'),
    ]);
  });

  it('receptionists open Register; a Provisional row opens it prefilled, data in memory only', async () => {
    const h = await render();
    expect(h.el.querySelector('[data-testid="register-patient"]')?.getAttribute('href')).toBe(
      '/patients/register',
    );
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    await searchByNationalId(h);
    const buttons = h.el.querySelectorAll('[data-testid="complete-registration"]');
    expect(buttons.length).toBe(1); // the Provisional row only
    (buttons[0] as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith(['/patients', PROVISIONAL.id, 'register']);
    expect(TestBed.inject(RegisterHandoff).takePrefill(PROVISIONAL.id)).toEqual({
      id: PROVISIONAL.id,
      nameAr: PROVISIONAL.fullNameAr,
      nameEn: PROVISIONAL.fullNameEn,
      mobile: PROVISIONAL.mobile,
      centerId: PROVISIONAL.registeredCenterId,
    });
  });

  it('doctors get no Register actions', async () => {
    const h = await render([DOCTOR]);
    expect(h.el.querySelector('[data-testid="register-patient"]')).toBeNull();
    await searchByNationalId(h);
    expect(h.el.querySelector('[data-testid="complete-registration"]')).toBeNull();
  });

  it('back from Register, shows the patient by MRN instead of the default list', async () => {
    spyOn(RegisterHandoff.prototype, 'takeSearch').and.returnValue({ mrn: '0000123-0' });
    const h = setUpPatients(PatientsPage, { roles: [RECEPTIONIST] });
    await h.fixture.whenStable();
    const req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({ mrn: '0000123-0', page: 0, size: 20 });
    h.backend.verify();
  });

  it('opens on the default list: paging only in the body, rows, title and hint (AR / RTL)', async () => {
    const storage = { local: localStorage.length, session: sessionStorage.length };
    const h = setUpPatients(PatientsPage, { roles: [RECEPTIONIST], centerIds: ['c1'] });
    await h.fixture.whenStable();
    const req = h.backend.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ page: 0, size: 20 });
    expect(req.request.urlWithParams).toBe(URL);
    req.flush(pageOf([REGISTERED, PROVISIONAL], 45, 3));
    await h.fixture.whenStable();
    expect(document.documentElement.dir).toBe('rtl');
    expect(h.el.querySelector('h2')?.textContent?.trim()).toBe('المرضى');
    expect(text(h, 'patients-hint')).toBe(h.t('patients.list.hint'));
    expect(snapshot(h.el, '[data-testid="status-badge"]')).toEqual(['مسجّل', 'مبدئي']);
    expect(text(h, 'pagination-total')).toBe('الإجمالي: 45');
    expect(text(h, 'pagination-page')).toBe('صفحة 1 من 3');
    expect(h.el.querySelector('[data-testid="clear"]')).toBeNull();
    expect(localStorage.length).toBe(storage.local);
    expect(sessionStorage.length).toBe(storage.session);
    h.backend.verify();
  });

  it('EN: title, hint and paging texts', async () => {
    const h = await render([RECEPTIONIST], pageOf([REGISTERED], 45, 3));
    await h.useLanguage('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(h.el.querySelector('h2')?.textContent?.trim()).toBe('Patients');
    expect(text(h, 'patients-hint')).toBe(
      'Patients of your centers. Search by National ID, mobile, MRN, name or passport to find a patient.',
    );
    expect(text(h, 'pagination-total')).toBe('Total: 45');
    expect(text(h, 'pagination-page')).toBe('Page 1 of 3');
    expect(text(h, 'pagination-next')).toBe('Next');
    await h.useLanguage('ar');
  });

  it('pages the default list; a new size and a new search go back to page 0', async () => {
    const h = await render([RECEPTIONIST], pageOf([REGISTERED], 45, 3));
    click(h.el, 'pagination-next');
    let req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({ page: 1, size: 20 });
    req.flush(pageOf([PROVISIONAL], 45, 3));
    await h.fixture.whenStable();
    expect(text(h, 'pagination-page')).toBe('صفحة 2 من 3');
    expect(snapshot(h.el, '[data-testid="status-badge"]')).toEqual(['مبدئي']);

    const size = h.el.querySelector<HTMLSelectElement>('[data-testid="pagination-size"]')!;
    size.value = '50';
    size.dispatchEvent(new Event('change'));
    req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({ page: 0, size: 50 });
    req.flush(pageOf([REGISTERED], 45, 1));
    await h.fixture.whenStable();
    expect(text(h, 'pagination-page')).toBe('صفحة 1 من 1');
    expect(
      h.el.querySelector<HTMLButtonElement>('[data-testid="pagination-next"]')!.disabled,
    ).toBeTrue();

    type(h.el, 'nationalId', '29001150101234');
    click(h.el, 'search');
    req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({ nationalId: '29001150101234', page: 0, size: 50 });
    req.flush(pageOf([REGISTERED, PROVISIONAL], 120, 3));
    await h.fixture.whenStable();

    // Search results page with the same control, keeping the key.
    click(h.el, 'pagination-next');
    req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({ nationalId: '29001150101234', page: 1, size: 50 });
    req.flush(pageOf([INACTIVE], 120, 3));
    await h.fixture.whenStable();
    expect(text(h, 'pagination-page')).toBe('صفحة 2 من 3');
    expect(location.href).not.toContain('page');
    h.backend.verify();
  });

  it('searches an Arabic name as nameAr and an English name as nameEn, date of birth optional', async () => {
    const h = await render();
    await chooseKind(h, 'name');
    type(h.el, 'name', ' منى  أحمد ');
    click(h.el, 'search');
    let req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({ nameAr: 'منى أحمد', page: 0, size: 20 });
    req.flush(pageOf([REGISTERED]));
    await h.fixture.whenStable();

    type(h.el, 'name', 'Mona Ahmed');
    type(h.el, 'dateOfBirth', '1990-01-15');
    click(h.el, 'search');
    req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({
      nameEn: 'Mona Ahmed',
      dateOfBirth: '1990-01-15',
      page: 0,
      size: 20,
    });
    req.flush(pageOf([REGISTERED]));
    await h.fixture.whenStable();
    expect(location.href).not.toContain('Mona');
    h.backend.verify();
  });

  it('shows an invalid English name on the name field', async () => {
    const h = await render();
    await chooseKind(h, 'name');
    type(h.el, 'name', 'M');
    click(h.el, 'search');
    const { body, opts } = problem(422, 'patient.name-en-invalid');
    h.backend.expectOne(URL).flush(body, opts);
    await h.fixture.whenStable();
    expect(text(h, 'input-error')).toBe(h.t('errors.patient.name-en-invalid'));
  });

  it('Clear empties the search and goes back to the default list, page 0', async () => {
    const h = await render([RECEPTIONIST], pageOf([REGISTERED], 45, 3));
    await searchByNationalId(h);
    click(h.el, 'clear');
    const req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({ page: 0, size: 20 });
    req.flush(pageOf([REGISTERED], 45, 3));
    await h.fixture.whenStable();
    expect(h.el.querySelector<HTMLInputElement>('input[name="nationalId"]')!.value).toBe('');
    expect(h.el.querySelector('[data-testid="clear"]')).toBeNull();
    expect(text(h, 'pagination-total')).toBe('الإجمالي: 45');
  });

  it('empty: says the centers have no patients, or that the search found none', async () => {
    const h = await render();
    expect(text(h, 'no-results')).toBe(h.t('patients.list.none'));
    expect(h.el.querySelector('[data-testid="pagination"]')).toBeNull();
    type(h.el, 'nationalId', '29001150101234');
    click(h.el, 'search');
    h.backend.expectOne(URL).flush(pageOf([]));
    await h.fixture.whenStable();
    expect(text(h, 'no-results')).toBe(h.t('patients.search.none'));
  });

  it('error: the list fails with a message and Retry asks for the same page again', async () => {
    const h = setUpPatients(PatientsPage, { roles: [RECEPTIONIST] });
    await h.fixture.whenStable();
    const { body, opts } = problem(500, 'server.error');
    h.backend.expectOne(URL).flush(body, opts);
    await h.fixture.whenStable();
    expect(text(h, 'load-failed')).toContain(h.t('patients.list.failed'));
    click(h.el, 'retry');
    const req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({ page: 0, size: 20 });
    req.flush(pageOf([REGISTERED]));
    await h.fixture.whenStable();
    expect(h.el.querySelector('[data-testid="load-failed"]')).toBeNull();
    expect(snapshot(h.el, '[data-testid="status-badge"]')).toEqual(['مسجّل']);
  });

  it('cancels the request in flight when the user searches or pages again', async () => {
    const h = setUpPatients(PatientsPage, { roles: [RECEPTIONIST] });
    await h.fixture.whenStable();
    const first = h.backend.expectOne(URL);
    type(h.el, 'nationalId', '29001150101234');
    click(h.el, 'search');
    expect(first.cancelled).toBeTrue();
    const second = h.backend.expectOne(URL);
    expect(second.request.body).toEqual({ nationalId: '29001150101234', page: 0, size: 20 });
    second.flush(pageOf([REGISTERED], 45, 3));
    await h.fixture.whenStable();
    click(h.el, 'pagination-next');
    const third = h.backend.expectOne(URL);
    searchAgain(h);
    expect(third.cancelled).toBeTrue();
    h.backend.expectOne(URL).flush(pageOf([]));
    h.backend.verify();
  });

  function searchAgain(h: Harness) {
    type(h.el, 'nationalId', '29001150101235');
    click(h.el, 'search');
  }
});
