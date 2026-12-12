import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';

import { click, problem, type } from '../../admin/admin-testing';
import { RECEPTIONIST } from '../../menu';
import { PatientStatus } from '../patients.models';
import { CENTER_A, setUpPatients, snapshot } from '../patients-testing';
import { SetInactiveDialog, SetInactiveDialogData, cairoToday } from './set-inactive-dialog';

const URL = '/api/v1/patients/p1/deactivate';
const DOCTORS_URL = '/api/v1/patients/reference/doctors';
const DOCTORS = [
  { id: 'd1', fullNameAr: 'د. سامي يوسف', fullNameEn: 'Dr. Sami Youssef' },
  { id: 'd2', fullNameAr: 'د. هالة فؤاد', fullNameEn: null },
];

describe('SetInactiveDialog', () => {
  let close: jasmine.Spy;

  async function render(status: PatientStatus = 'REGISTERED') {
    close = jasmine.createSpy('close');
    const data: SetInactiveDialogData = { patientId: 'p1', status, dateOfBirth: '1990-01-15' };
    TestBed.overrideProvider(DialogRef, { useValue: { close } });
    TestBed.overrideProvider(DIALOG_DATA, { useValue: data });
    const h = setUpPatients(SetInactiveDialog, { roles: [RECEPTIONIST], centerIds: [CENTER_A] });
    await h.fixture.whenStable();
    return h;
  }

  function choose(el: HTMLElement, testId: string, value: string) {
    const select = el.querySelector<HTMLSelectElement>(`[data-testid="${testId}"] select`)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
  }

  async function chooseDeceased(h: Awaited<ReturnType<typeof render>>) {
    choose(h.el, 'reason-select', 'DECEASED');
    await h.fixture.whenStable();
    const req = h.backend.expectOne(DOCTORS_URL);
    expect(req.request.method).toBe('GET');
    req.flush(DOCTORS);
    await h.fixture.whenStable();
  }

  it('offers DECEASED only for a Registered patient', async () => {
    let h = await render('REGISTERED');
    expect(snapshot(h.el, '[data-testid="reason-select"] option')).toEqual([
      h.t('patients.register.choose'),
      'متوفى',
      'بناءً على طلب المريض',
    ]);
    h.fixture.destroy();
    TestBed.resetTestingModule();
    h = await render('PROVISIONAL');
    expect(snapshot(h.el, '[data-testid="reason-select"] option')).toEqual([
      h.t('patients.register.choose'),
      'بناءً على طلب المريض',
    ]);
  });

  it('PATIENT_REQUEST: posts the reason and note only; no doctor list', async () => {
    const h = await render();
    choose(h.el, 'reason-select', 'PATIENT_REQUEST');
    type(h.el, 'note', '  written request #12 ');
    click(h.el, 'save');
    h.backend.expectNone(DOCTORS_URL);
    const req = h.backend.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ reason: 'PATIENT_REQUEST', note: 'written request #12' });
    req.flush({ id: 'p1', status: 'INACTIVE', inactiveReason: 'PATIENT_REQUEST', version: 3 });
    await h.fixture.whenStable();
    expect(close).toHaveBeenCalledWith(jasmine.objectContaining({ status: 'INACTIVE' }));
  });

  it('DECEASED: picks the confirming doctor from the active doctors and posts the date', async () => {
    const h = await render();
    await chooseDeceased(h);
    expect(snapshot(h.el, '[data-testid="doctor-select"] option')).toEqual([
      h.t('patients.register.choose'),
      'د. سامي يوسف',
      'د. هالة فؤاد',
    ]);
    await h.useLanguage('en');
    expect(snapshot(h.el, '[data-testid="doctor-select"] option')).toEqual([
      h.t('patients.register.choose'),
      'Dr. Sami Youssef',
      'د. هالة فؤاد',
    ]);
    type(h.el, 'dateOfDeath', '2026-12-01');
    choose(h.el, 'doctor-select', 'd2');
    type(h.el, 'note', 'hospital certificate');
    click(h.el, 'save');
    expect(h.backend.expectOne(URL).request.body).toEqual({
      reason: 'DECEASED',
      note: 'hospital certificate',
      dateOfDeath: '2026-12-01',
      confirmingDoctorId: 'd2',
    });
  });

  it('DECEASED: requires date and doctor, and refuses a date of death in the future', async () => {
    const h = await render();
    await chooseDeceased(h);
    type(h.el, 'note', 'x');
    click(h.el, 'save');
    await h.fixture.whenStable();
    h.backend.expectNone(URL);
    expect(snapshot(h.el, '[data-testid="input-error"]').length).toBeGreaterThan(0);

    type(h.el, 'dateOfDeath', '2999-01-01');
    choose(h.el, 'doctor-select', 'd1');
    click(h.el, 'save');
    await h.fixture.whenStable();
    h.backend.expectNone(URL);
    expect(snapshot(h.el, '[data-testid="input-error"]')).toContain(
      h.t('errors.patient.date-of-death-invalid'),
    );
    expect(cairoToday(new Date('2026-12-12T23:30:00Z'))).toBe('2026-12-13');
  });

  it('shows patient.doctor-invalid (422) on the doctor select', async () => {
    const h = await render();
    await chooseDeceased(h);
    type(h.el, 'dateOfDeath', '2026-12-01');
    choose(h.el, 'doctor-select', 'd1');
    type(h.el, 'note', 'x');
    click(h.el, 'save');
    const p = problem(422, 'patient.doctor-invalid');
    h.backend.expectOne(URL).flush(p.body, p.opts);
    await h.fixture.whenStable();
    expect(close).not.toHaveBeenCalled();
    expect(h.el.querySelector('[data-testid="doctor-select"]')!.textContent).toContain(
      h.t('errors.patient.doctor-invalid'),
    );
  });

  it('tells the receptionist when the org has no active doctor', async () => {
    const h = await render();
    choose(h.el, 'reason-select', 'DECEASED');
    await h.fixture.whenStable();
    h.backend.expectOne(DOCTORS_URL).flush([]);
    await h.fixture.whenStable();
    expect(snapshot(h.el, '[data-testid="no-doctors"]')).toEqual([
      h.t('patients.detail.inactive.noDoctors'),
    ]);
  });
});
