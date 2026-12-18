import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ClgDialogService } from '@clingrove/ui';
import { of } from 'rxjs';

import { click, problem } from '../../admin/admin-testing';
import { DOCTOR, ORG_ADMIN, RECEPTIONIST } from '../../menu';
import { CoverageView, PatientDetail } from '../patients.models';
import { GuardianView } from '../register/register.models';
import { CENTER_A, setUpPatients, snapshot } from '../patients-testing';
import { RegisterHandoff } from '../register/register-handoff';
import { PatientDetailPage, REVEAL_MS, ageOn, canReactivate } from './patient-detail-page';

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

describe('ageOn', () => {
  it('counts whole years, a year less before the birthday', () => {
    expect(ageOn('1990-01-15', '2026-01-15')).toBe(36);
    expect(ageOn('1990-01-15', '2026-01-14')).toBe(35);
    expect(ageOn('1990-12-31', '2026-06-01')).toBe(35);
  });
});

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

  /** Opens the header's "⋯" menu (rendered in the overlay) and says whether it holds `testId`. */
  async function inMenu(
    h: { el: HTMLElement; fixture: { whenStable(): Promise<unknown> } },
    testId: string,
  ) {
    h.el.querySelector<HTMLButtonElement>('[data-testid="more-actions"]')!.click();
    await h.fixture.whenStable();
    return document.querySelector(`.cdk-overlay-container [data-testid="${testId}"]`) !== null;
  }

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
    // Personal and Contact groups; the mobile is a phone link; the age follows the date of birth.
    expect(snapshot(h.el, 'h3')).toEqual(['Personal', 'Contact']);
    expect(snapshot(h.el, '[data-testid="group-contact"] dt')).toContain('Mobile');
    const tel = h.el.querySelector<HTMLAnchorElement>('[data-testid="group-contact"] a')!;
    expect(tel.getAttribute('href')).toBe('tel:+201001234567');
    expect(snapshot(h.el, '[data-testid="age"]')[0]).toMatch(/^· \d+ years$/);
  });

  it('receptionist: can set a Registered patient inactive; no read-only note', async () => {
    const h = await render();
    expect(await inMenu(h, 'set-inactive')).toBeTrue();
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
    await inMenu(h, 'set-inactive');
    document.querySelector<HTMLElement>('[data-testid="set-inactive"]')!.click();
    expect(open.calls.mostRecent().args[1]).toEqual({
      data: { patientId: 'p1', status: 'REGISTERED', dateOfBirth: '1990-01-15' },
    });
    h.backend.expectOne(URL).flush(INACTIVE_REQUEST);
    await h.fixture.whenStable();
    expect(snapshot(h.el, '[data-testid="reason-badge"]')).toEqual(['بناءً على طلب المريض']);
    expect(has(h.el, 'more-actions')).toBeFalse();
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
    expect(has(h.el, 'more-actions')).toBeFalse();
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

  it('arrow keys move the selection and the focus to the next tab', async () => {
    const h = await render(DETAIL, [RECEPTIONIST]);
    const first = h.el.querySelector<HTMLButtonElement>('[data-testid="tab-demographics"]')!;
    first.focus();
    // Arabic (the default here): the next tab is to the left.
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await h.fixture.whenStable();
    const second = h.el.querySelector<HTMLButtonElement>('[data-testid="tab-identifiers"]')!;
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(second);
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
    // The way back sits inside the not-found message, with an icon above the title.
    const notFound = h.el.querySelector('[data-testid="not-found"]')!;
    expect(notFound.querySelector('[data-testid="back"]')?.getAttribute('href')).toBe('/patients');
    expect(notFound.querySelector('svg')).not.toBeNull();
  });
  describe('Guardians tab', () => {
    const GUARDIANS: GuardianView[] = [
      {
        guardianId: 'g2',
        relationship: 'MOTHER',
        relationshipNote: null,
        fullNameAr: 'سارة علي',
        fullNameEn: 'Sara Ali',
        mobile: '+201112345678',
        idType: 'PASSPORT',
        idMasked: 'A******7',
        primary: false,
        active: true,
        endedAt: null,
      },
      {
        guardianId: 'g1',
        relationship: 'FATHER',
        relationshipNote: null,
        fullNameAr: 'أحمد محمد',
        fullNameEn: 'Ahmed Mohamed',
        mobile: '+201012345678',
        idType: 'NATIONAL_ID',
        idMasked: '2**********235',
        primary: true,
        active: true,
        endedAt: null,
      },
      {
        guardianId: 'g0',
        relationship: 'OTHER',
        relationshipNote: 'خال',
        fullNameAr: 'خالد حسن',
        fullNameEn: null,
        mobile: null,
        idType: 'NATIONAL_ID',
        idMasked: '2**********111',
        primary: false,
        active: false,
        endedAt: '2026-11-01T08:00:00Z',
      },
    ];

    async function openTab(h: Awaited<ReturnType<typeof render>>) {
      click(h.el, 'tab-guardians');
      await h.fixture.whenStable();
    }

    it('loads GET …/guardians when opened and shows them, primary first (ar / en)', async () => {
      const h = await render();
      h.backend.expectNone(`${URL}/guardians`);
      await openTab(h);
      const req = h.backend.expectOne(`${URL}/guardians`);
      expect(req.request.method).toBe('GET');
      req.flush(GUARDIANS);
      await h.fixture.whenStable();

      expect(
        snapshot(h.el, '[data-testid="guardians-active"] [data-testid="guardian-name"]'),
      ).toEqual(['أحمد محمد', 'سارة علي']);
      expect(snapshot(h.el, '[data-testid="guardian-primary"]')).toEqual([
        h.t('patients.detail.guardians.primary'),
      ]);
      expect(snapshot(h.el, '[data-testid="guardian-id"]')).toEqual([
        '2**********235',
        'A******7',
        '2**********111',
      ]);
      expect(snapshot(h.el, '[data-testid="guardian-mobile"]')).toEqual([
        '+201012345678',
        '+201112345678',
      ]);
      // The ended guardian is history.
      expect(
        snapshot(h.el, '[data-testid="guardians-ended"] [data-testid="guardian-name"]'),
      ).toEqual(['خالد حسن']);
      expect(snapshot(h.el, '[data-testid="guardian-ended"]')).toEqual([
        h.t('patients.detail.guardians.ended'),
      ]);
      expect(snapshot(h.el, '[data-testid="guardian-relationship"]')[2]).toContain('خال');

      await h.useLanguage('en');
      expect(
        snapshot(h.el, '[data-testid="guardians-active"] [data-testid="guardian-name"]'),
      ).toEqual(['Ahmed Mohamed', 'Sara Ali']);
      expect(snapshot(h.el, '[data-testid="guardian-relationship"]').slice(0, 2)).toEqual([
        'Father',
        'Mother',
      ]);

      // Opened again: no second (audited) read.
      click(h.el, 'tab-demographics');
      await h.fixture.whenStable();
      await openTab(h);
      h.backend.expectNone(`${URL}/guardians`);
      expect(h.el.querySelectorAll('[data-testid="guardian-card"]').length).toBe(3);
    });

    it('says when there are no guardians', async () => {
      const h = await render();
      await openTab(h);
      h.backend.expectOne(`${URL}/guardians`).flush([]);
      await h.fixture.whenStable();
      expect(has(h.el, 'guardians-empty')).toBeTrue();
    });

    it('a failed read can be tried again', async () => {
      const h = await render();
      await openTab(h);
      const p = problem(403, 'common.forbidden');
      h.backend.expectOne(`${URL}/guardians`).flush(p.body, p.opts);
      await h.fixture.whenStable();
      expect(has(h.el, 'guardians-failed')).toBeTrue();
      h.el.querySelector<HTMLButtonElement>('[data-testid="guardians-failed"] button')!.click();
      await h.fixture.whenStable();
      h.backend.expectOne(`${URL}/guardians`).flush(GUARDIANS.slice(0, 1));
      await h.fixture.whenStable();
      expect(h.el.querySelectorAll('[data-testid="guardian-card"]').length).toBe(1);
    });

    it('a doctor reads the guardians too', async () => {
      const h = await render(DETAIL, [DOCTOR]);
      await openTab(h);
      h.backend.expectOne(`${URL}/guardians`).flush(GUARDIANS);
      await h.fixture.whenStable();
      expect(h.el.querySelectorAll('[data-testid="guardian-card"]').length).toBe(3);
    });
  });

  describe('Coverage tab', () => {
    const COVERAGES: CoverageView[] = [
      {
        id: 'cv2',
        payerId: 'payer-2',
        payerType: 'CORPORATE',
        payerNameAr: 'شركة النيل',
        payerNameEn: 'Nile Co.',
        memberNo: 'E-77',
        policyNo: null,
        planName: null,
        validUntil: null,
        primary: false,
        active: true,
        version: 1,
      },
      {
        id: 'cv1',
        payerId: 'payer-1',
        payerType: 'INSURANCE',
        payerNameAr: 'مصر للتأمين',
        payerNameEn: 'Misr Insurance',
        memberNo: 'M-1',
        policyNo: 'P-9',
        planName: 'Gold',
        validUntil: '2027-06-30',
        primary: true,
        active: true,
        version: 3,
      },
      {
        id: 'cv0',
        payerId: 'payer-0',
        payerType: 'INSURANCE',
        payerNameAr: 'أليانز',
        payerNameEn: null,
        memberNo: 'A-5',
        policyNo: null,
        planName: null,
        validUntil: null,
        primary: false,
        active: false,
        version: 1,
      },
    ];

    async function openTab(h: Awaited<ReturnType<typeof render>>) {
      click(h.el, 'tab-coverage');
      await h.fixture.whenStable();
    }

    it('loads GET …/coverages when opened and shows the payer names, never the IDs (ar / en)', async () => {
      const h = await render();
      h.backend.expectNone(`${URL}/coverages`);
      await openTab(h);
      const req = h.backend.expectOne(`${URL}/coverages`);
      expect(req.request.method).toBe('GET');
      req.flush(COVERAGES);
      await h.fixture.whenStable();

      expect(
        snapshot(h.el, '[data-testid="coverages-active"] [data-testid="coverage-payer"]'),
      ).toEqual(['مصر للتأمين', 'شركة النيل']);
      expect(
        snapshot(h.el, '[data-testid="coverages-ended"] [data-testid="coverage-payer"]'),
      ).toEqual(['أليانز']);
      expect(snapshot(h.el, '[data-testid="coverage-primary"]')).toEqual([
        h.t('patients.detail.guardians.primary'),
      ]);
      expect(snapshot(h.el, '[data-testid="coverage-member"]')).toEqual(['M-1', 'E-77', 'A-5']);
      expect(h.el.textContent).not.toContain('payer-1');

      await h.useLanguage('en');
      expect(snapshot(h.el, '[data-testid="coverage-payer"]')).toEqual([
        'Misr Insurance',
        'Nile Co.',
        'أليانز',
      ]);
      expect(h.el.textContent).toContain('Corporate');
      expect(h.el.textContent).not.toContain('payer-');

      // Opened again: no second (audited) read.
      click(h.el, 'tab-demographics');
      await h.fixture.whenStable();
      await openTab(h);
      h.backend.expectNone(`${URL}/coverages`);
    });

    it('no coverage is self-pay (ar / en)', async () => {
      const h = await render();
      await openTab(h);
      h.backend.expectOne(`${URL}/coverages`).flush([]);
      await h.fixture.whenStable();
      expect(snapshot(h.el, '[data-testid="coverages-empty"]')).toEqual(['بدون تغطية: على نفقته.']);
      await h.useLanguage('en');
      expect(snapshot(h.el, '[data-testid="coverages-empty"]')).toEqual(['No coverage: self-pay.']);
    });

    it('a failed read can be tried again', async () => {
      const h = await render();
      await openTab(h);
      const p = problem(403, 'common.forbidden');
      h.backend.expectOne(`${URL}/coverages`).flush(p.body, p.opts);
      await h.fixture.whenStable();
      expect(has(h.el, 'coverages-failed')).toBeTrue();
      h.el.querySelector<HTMLButtonElement>('[data-testid="coverages-failed"] button')!.click();
      await h.fixture.whenStable();
      h.backend.expectOne(`${URL}/coverages`).flush(COVERAGES.slice(0, 1));
      await h.fixture.whenStable();
      expect(h.el.querySelectorAll('[data-testid="coverage-card"]').length).toBe(1);
    });
  });
});
