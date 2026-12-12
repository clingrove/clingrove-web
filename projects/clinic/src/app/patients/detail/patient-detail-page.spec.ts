import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ClgDialogService } from '@clingrove/ui';
import { of } from 'rxjs';

import { click, problem } from '../../admin/admin-testing';
import { DOCTOR, ORG_ADMIN, RECEPTIONIST } from '../../menu';
import { PatientDetail } from '../patients.models';
import { CENTER_A, setUpPatients, snapshot } from '../patients-testing';
import { RegisterHandoff } from '../register/register-handoff';
import { PatientDetailPage, REVEAL_MS, canReactivate } from './patient-detail-page';

const URL = '/api/v1/patients/p1';

export const DETAIL: PatientDetail = {
  id: 'p1',
  status: 'REGISTERED',
  mrn: '0000123-0',
  fullNameAr: 'منى أحمد علي',
  fullNameEn: 'Mona Ahmed Ali',
  gender: 'FEMALE',
  dateOfBirth: '1990-01-15',
  nationalityCode: 'EG',
  identityKind: 'NATIONAL_ID',
  nationalIdMasked: '2**********234',
  passportMasked: null,
  passportCountry: null,
  maritalStatus: null,
  occupation: null,
  mobile: '+201001234567',
  address: { governorateCode: 'CAI', city: null, address: null },
  referralSourceId: null,
  referralNote: null,
  registeredCenterId: CENTER_A,
  registeredVia: 'QR_FORM',
  registeredAt: '2026-12-01T08:00:00Z',
  provisionalExpiresAt: null,
  inactiveReason: null,
  inactiveAt: null,
  dateOfDeath: null,
  adultUpdateDue: false,
  version: 2,
};

const INACTIVE_REQUEST: PatientDetail = {
  ...DETAIL,
  status: 'INACTIVE',
  inactiveReason: 'PATIENT_REQUEST',
  inactiveAt: '2026-12-10T08:00:00Z',
};

const DECEASED: PatientDetail = {
  ...INACTIVE_REQUEST,
  inactiveReason: 'DECEASED',
  dateOfDeath: '2026-12-09',
};

describe('canReactivate', () => {
  it('lets an Org Admin reactivate DECEASED, a receptionist the rest, nobody LINKED', () => {
    expect(canReactivate('DECEASED', [RECEPTIONIST])).toBeFalse();
    expect(canReactivate('DECEASED', [ORG_ADMIN])).toBeTrue();
    expect(canReactivate('PATIENT_REQUEST', [RECEPTIONIST])).toBeTrue();
    expect(canReactivate('EXPIRED_PROVISIONAL', [RECEPTIONIST])).toBeTrue();
    expect(canReactivate('PATIENT_REQUEST', [DOCTOR])).toBeFalse();
    expect(canReactivate('LINKED_TO_EXISTING', [RECEPTIONIST, ORG_ADMIN])).toBeFalse();
    expect(canReactivate(null, [RECEPTIONIST])).toBeFalse();
  });
});

describe('PatientDetailPage', () => {
  async function render(patient: PatientDetail = DETAIL, roles: string[] = [RECEPTIONIST]) {
    const h = setUpPatients(PatientDetailPage, { roles, centerIds: [CENTER_A] });
    h.fixture.componentRef.setInput('id', 'p1');
    await h.fixture.whenStable();
    const req = h.backend.expectOne(URL);
    expect(req.request.method).toBe('GET');
    req.flush(patient);
    await h.fixture.whenStable();
    return h;
  }

  const has = (el: HTMLElement, testId: string) =>
    el.querySelector(`[data-testid="${testId}"]`) !== null;

  it('shows the header, badges and the six tabs in Arabic and English', async () => {
    const h = await render();
    expect(snapshot(h.el, '[data-testid="patient-name"]')).toEqual(['منى أحمد علي']);
    expect(snapshot(h.el, '[data-testid="patient-mrn"]')).toEqual(['0000123-0']);
    expect(snapshot(h.el, '[data-testid="status-badge"]')).toEqual([
      h.t('patients.status.REGISTERED'),
    ]);
    expect(has(h.el, 'self-check-in-badge')).toBeTrue();
    expect(snapshot(h.el, '[role="tab"]')).toEqual([
      'البيانات الشخصية',
      'الهوية',
      'أولياء الأمور',
      'التغطية',
      'الموافقات',
      'السجل',
    ]);
    expect(h.el.querySelector('[role="tab"]')!.getAttribute('aria-selected')).toBe('true');
    expect(snapshot(h.el, '[data-testid="field"] dd')).toContain(
      h.t('patients.register.gender.FEMALE'),
    );

    await h.useLanguage('en');
    expect(snapshot(h.el, '[data-testid="patient-name"]')).toEqual(['Mona Ahmed Ali']);
    expect(snapshot(h.el, '[role="tab"]')).toEqual([
      'Demographics',
      'Identifiers',
      'Guardians',
      'Coverage',
      'Consents',
      'History',
    ]);
    expect(snapshot(h.el, '[data-testid="field"] dd')).toContain('Cairo');
  });

  it('receptionist: can set a Registered patient inactive; no read-only note', async () => {
    const h = await render();
    expect(has(h.el, 'set-inactive')).toBeTrue();
    expect(has(h.el, 'register')).toBeFalse();
    expect(has(h.el, 'reactivate')).toBeFalse();
    expect(has(h.el, 'read-only')).toBeFalse();
  });

  it('reloads the patient after Set inactive', async () => {
    const h = await render();
    const dialogs = TestBed.inject(ClgDialogService);
    const open = spyOn(dialogs, 'open').and.returnValue({
      closed: of({ id: 'p1', status: 'INACTIVE' }),
    } as never);
    click(h.el, 'set-inactive');
    expect(open.calls.mostRecent().args[1]).toEqual({
      data: { patientId: 'p1', status: 'REGISTERED', dateOfBirth: '1990-01-15' },
    });
    h.backend.expectOne(URL).flush(INACTIVE_REQUEST);
    await h.fixture.whenStable();
    expect(snapshot(h.el, '[data-testid="reason-badge"]')).toEqual(['بناءً على طلب المريض']);
    expect(has(h.el, 'set-inactive')).toBeFalse();
  });

  it('doctor: read only, no actions', async () => {
    const h = await render(DETAIL, [DOCTOR]);
    expect(snapshot(h.el, '[data-testid="read-only"]')).toEqual([
      h.t('patients.detail.readOnlyDoctor'),
    ]);
    expect(snapshot(h.el, '[data-testid="actions"] button')).toEqual([]);
  });

  it('Inactive patient: read only; the receptionist may reactivate a patient request', async () => {
    const h = await render(INACTIVE_REQUEST);
    const dialogs = TestBed.inject(ClgDialogService);
    expect(snapshot(h.el, '[data-testid="read-only"]')).toEqual([
      h.t('patients.detail.readOnlyInactive'),
    ]);
    expect(has(h.el, 'set-inactive')).toBeFalse();
    spyOn(dialogs, 'open').and.returnValue({ closed: of('written request #12') } as never);
    click(h.el, 'reactivate');
    const req = h.backend.expectOne(`${URL}/reactivate`);
    expect(req.request.body).toEqual({ note: 'written request #12' });
    req.flush({ id: 'p1', status: 'REGISTERED' });
    h.backend.expectOne(URL).flush(DETAIL);
    await h.fixture.whenStable();
    expect(has(h.el, 'read-only')).toBeFalse();
  });

  it('DECEASED: only an Org Admin sees Reactivate', async () => {
    let h = await render(DECEASED, [RECEPTIONIST]);
    expect(has(h.el, 'reactivate')).toBeFalse();
    h.fixture.destroy();
    TestBed.resetTestingModule();
    h = await render(DECEASED, [RECEPTIONIST, ORG_ADMIN]);
    expect(has(h.el, 'reactivate')).toBeTrue();
  });

  it('shows a server refusal on reactivate as a toast and keeps the page', async () => {
    const h = await render(INACTIVE_REQUEST);
    const dialogs = TestBed.inject(ClgDialogService);
    spyOn(dialogs, 'open').and.returnValue({ closed: of('note') } as never);
    click(h.el, 'reactivate');
    const p = problem(409, 'patient.reactivation-not-allowed');
    h.backend.expectOne(`${URL}/reactivate`).flush(p.body, p.opts);
    await h.fixture.whenStable();
    h.backend.expectNone(URL);
    expect(has(h.el, 'reactivate')).toBeTrue();
  });

  it('Provisional: Complete registration hands the name over in memory, not the URL', async () => {
    const h = await render({ ...DETAIL, status: 'PROVISIONAL', mrn: null });
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    click(h.el, 'register');
    expect(navigate).toHaveBeenCalledWith(['/patients', 'p1', 'register']);
    expect(TestBed.inject(RegisterHandoff).takePrefill('p1')).toEqual(
      jasmine.objectContaining({ id: 'p1', nameAr: 'منى أحمد علي', mobile: '+201001234567' }),
    );
  });

  describe('Show on identifiers', () => {
    beforeEach(() => jasmine.clock().install());
    afterEach(() => jasmine.clock().uninstall());

    it('reveals the full ID from GET …/identity and hides it again after 30 s', async () => {
      const h = await render();
      click(h.el, 'tab-identifiers');
      await h.fixture.whenStable();
      expect(snapshot(h.el, '[data-testid="national-id"]')).toEqual(['2**********234']);
      click(h.el, 'show-ids');
      const req = h.backend.expectOne(`${URL}/identity`);
      expect(req.request.method).toBe('GET');
      req.flush({
        patientId: 'p1',
        mrn: '0000123-0',
        nationalId: '29001150101234',
        passportNumber: null,
        passportCountry: null,
        cardExpiry: '2030-01-01',
      });
      await h.fixture.whenStable();
      expect(snapshot(h.el, '[data-testid="national-id"]')).toEqual(['29001150101234']);
      expect(has(h.el, 'hide-ids')).toBeTrue();

      jasmine.clock().tick(REVEAL_MS - 1);
      await h.fixture.whenStable();
      expect(snapshot(h.el, '[data-testid="national-id"]')).toEqual(['29001150101234']);
      jasmine.clock().tick(1);
      await h.fixture.whenStable();
      expect(snapshot(h.el, '[data-testid="national-id"]')).toEqual(['2**********234']);

      // Showing again asks the server again: nothing was kept.
      click(h.el, 'show-ids');
      h.backend.expectOne(`${URL}/identity`);
    });

    it('Hide clears the full ID at once', async () => {
      const h = await render();
      click(h.el, 'tab-identifiers');
      await h.fixture.whenStable();
      click(h.el, 'show-ids');
      h.backend.expectOne(`${URL}/identity`).flush({
        patientId: 'p1',
        mrn: null,
        nationalId: '29001150101234',
        passportNumber: null,
        passportCountry: null,
        cardExpiry: null,
      });
      await h.fixture.whenStable();
      click(h.el, 'hide-ids');
      await h.fixture.whenStable();
      expect(snapshot(h.el, '[data-testid="national-id"]')).toEqual(['2**********234']);
    });
  });

  it('shows not found when the server refuses the patient', async () => {
    const h = setUpPatients(PatientDetailPage, { roles: [DOCTOR], centerIds: [CENTER_A] });
    h.fixture.componentRef.setInput('id', 'p1');
    await h.fixture.whenStable();
    const p = problem(404, 'patient.not-found');
    h.backend.expectOne(URL).flush(p.body, p.opts);
    await h.fixture.whenStable();
    expect(has(h.el, 'not-found')).toBeTrue();
    expect(has(h.el, 'patient-header')).toBeFalse();
  });
});
