import { TestBed } from '@angular/core/testing';
import { ClgDialogService } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';
import { Router } from '@angular/router';
import { of } from 'rxjs';

import { click, problem, type } from '../admin/admin-testing';
import { DOCTOR, RECEPTIONIST } from '../menu';
import { PatientsPage, PatientSearchValues, searchRequest } from './patients-page';
import { INACTIVE, PROVISIONAL, REGISTERED, setUpPatients, snapshot } from './patients-testing';
import { RegisterHandoff } from './register/register-handoff';

const URL = '/api/v1/patients/search';
const EMPTY: PatientSearchValues = {
  nationalId: '',
  passportNumber: '',
  nationality: '',
  mrn: '',
  mobile: '',
  nameAr: '',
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
    expect(searchRequest('name', { ...EMPTY, nameAr: ' منى   أحمد ' })).toEqual({
      nameAr: 'منى أحمد',
    });
    expect(searchRequest('name', { ...EMPTY, nameAr: 'منى', dateOfBirth: '1990-01-15' })).toEqual({
      nameAr: 'منى',
      dateOfBirth: '1990-01-15',
    });
  });

  it('is null while the chosen field is empty, whatever the other fields hold', () => {
    expect(searchRequest('nationalId', { ...EMPTY, mobile: '01001234567' })).toBeNull();
    expect(searchRequest('name', { ...EMPTY, dateOfBirth: '1990-01-15' })).toBeNull();
  });
});

describe('PatientsPage', () => {
  async function render(roles: string[] = [RECEPTIONIST]) {
    const h = setUpPatients(PatientsPage, { roles, centerIds: ['c1'] });
    await h.fixture.whenStable();
    return h;
  }

  async function searchByNationalId(h: Awaited<ReturnType<typeof render>>) {
    type(h.el, 'nationalId', '29001150101234');
    click(h.el, 'search');
    const req = h.backend.expectOne(URL);
    req.flush({ content: [REGISTERED, PROVISIONAL, INACTIVE] });
    await h.fixture.whenStable();
    return req;
  }

  it('searches in a POST body, never in the URL or browser storage', async () => {
    const h = await render();
    const storage = { local: localStorage.length, session: sessionStorage.length };
    type(h.el, 'nationalId', '29001150101234');
    click(h.el, 'search');
    const req = h.backend.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ nationalId: '29001150101234' });
    expect(req.request.urlWithParams).toBe(URL);
    req.flush({ content: [] });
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
    expect(req.request.body).toEqual({ mobile: '01001234567' });
    req.flush({ content: [PROVISIONAL] });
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

  it('back from Register, shows the patient by MRN', async () => {
    spyOn(RegisterHandoff.prototype, 'takeSearch').and.returnValue({ mrn: '0000123-0' });
    const h = await render();
    const req = h.backend.expectOne(URL);
    expect(req.request.body).toEqual({ mrn: '0000123-0' });
  });
});
