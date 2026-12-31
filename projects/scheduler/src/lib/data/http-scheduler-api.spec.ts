import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable } from 'rxjs';

import { HttpSchedulerApi } from './http-scheduler-api';
import {
  APPOINTMENT_ERRORS,
  affectedCountOf,
  appointmentErrorKey,
  appointmentErrorOf,
  appointmentErrorStatus,
} from './scheduler-errors';

describe('HttpSchedulerApi', () => {
  let api: HttpSchedulerApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(HttpSchedulerApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function sent(call: Observable<unknown>) {
    call.subscribe();
    const { request } = http.expectOne(() => true);
    return {
      call: `${request.method} ${request.urlWithParams.replace('/api/v1/scheduling/', '')}`,
      body: request.body,
      ifMatch: request.headers.get('If-Match'),
      quiet: request.context.get(SKIP_ERROR_TOAST),
    };
  }

  it('reads by ids and dates', () => {
    const read = (call: string) => ({ call, body: null, ifMatch: null, quiet: false });
    expect(sent(api.centerConfig('c1'))).toEqual(read('GET centers/c1/configuration'));
    expect(sent(api.closedDates('c1'))).toEqual(read('GET centers/c1/closed-dates'));
    expect(sent(api.doctorHours('d1', 'c1'))).toEqual(read('GET doctors/d1/centers/c1/hours'));
    expect(sent(api.schedule('c1', '2026-12-26', '2027-01-01'))).toEqual(
      read('GET schedule?centerId=c1&from=2026-12-26&to=2027-01-01'),
    );
  });

  it('saves with If-Match from the version', () => {
    expect(
      sent(
        api.saveCenterConfig({ centerId: 'c1', defaultSlotMinutes: 30, days: null, version: 4 }),
      ),
    ).toEqual({
      call: 'PUT centers/c1/configuration',
      body: { defaultSlotMinutes: 30, days: null },
      ifMatch: '"4"',
      quiet: true,
    });
    expect(
      sent(
        api.saveDoctorHours({
          doctorId: 'd1',
          centerId: 'c1',
          slotMinutes: null,
          days: null,
          version: 0,
        }),
      ),
    ).toEqual({
      call: 'PUT doctors/d1/centers/c1/hours',
      body: { slotMinutes: null, days: null },
      ifMatch: '"0"',
      quiet: true,
    });
  });

  it('adds and removes closed dates and absences', () => {
    const absence = { doctorId: 'd1', centerId: 'c1', date: '2026-12-29' };
    const write = (call: string, body: unknown = null) => ({
      call,
      body,
      ifMatch: null,
      quiet: true,
    });
    expect(sent(api.addClosedDate('c1', '2027-01-07'))).toEqual(
      write('POST centers/c1/closed-dates', { date: '2027-01-07' }),
    );
    expect(sent(api.removeClosedDate('c1', '2027-01-07'))).toEqual(
      write('DELETE centers/c1/closed-dates/2027-01-07'),
    );
    expect(sent(api.addAbsence(absence))).toEqual(
      write('POST doctors/d1/centers/c1/absences', { date: '2026-12-29' }),
    );
    expect(sent(api.removeAbsence(absence))).toEqual(
      write('DELETE doctors/d1/centers/c1/absences/2026-12-29'),
    );
  });

  it('reads what needs rebooking in a center', () => {
    expect(sent(api.rebooking('c1'))).toEqual({
      call: 'GET centers/c1/rebooking',
      body: null,
      ifMatch: null,
      quiet: false,
    });
  });

  it('marks an automatic refresh and shows no toast when it fails', () => {
    const refresh = (call: string) => ({ call, body: null, ifMatch: null, quiet: true });
    expect(sent(api.schedule('c1', '2026-12-26', '2027-01-01', { refresh: true }))).toEqual(
      refresh('GET schedule?centerId=c1&from=2026-12-26&to=2027-01-01&refresh=true'),
    );
    expect(sent(api.rebooking('c1', { refresh: true }))).toEqual(
      refresh('GET centers/c1/rebooking?refresh=true'),
    );
  });

  it('searches in the body: no name or mobile in the URL', () => {
    const request = { mobile: '01900000101' };
    expect(sent(api.searchAppointments(request))).toEqual({
      call: 'POST appointments/search',
      body: request,
      ifMatch: null,
      quiet: true,
    });
  });

  describe('appointments', () => {
    const write = (call: string, body: unknown, ifMatch: string | null = null) => ({
      call,
      body,
      ifMatch,
      quiet: true,
    });
    const read = (call: string) => ({ call, body: null, ifMatch: null, quiet: false });

    it('reads, adds and saves types', () => {
      const type = { nameAr: 'إجراء', nameEn: 'Procedure', slots: 2, active: true };
      expect(sent(api.appointmentTypes())).toEqual(read('GET appointment-types'));
      expect(sent(api.addAppointmentType(type))).toEqual(write('POST appointment-types', type));
      expect(sent(api.saveAppointmentType({ ...type, id: 't1', version: 3 }))).toEqual(
        write('PUT appointment-types/t1', type, '"3"'),
      );
    });

    it('books and reads by id: the patient is an id in the body', () => {
      const booking = {
        centerId: 'c1',
        doctorId: 'd1',
        date: '2026-12-29',
        start: '10:00',
        typeId: 't1',
        slots: 2,
        patientId: 'p1',
        walkIn: false,
      };
      expect(sent(api.bookAppointment(booking))).toEqual(write('POST appointments', booking));
      // Quiet: the details dialog shows the failure itself.
      expect(sent(api.appointment('a1'))).toEqual({
        ...read('GET appointments/a1'),
        quiet: true,
      });
    });

    it('changes with If-Match from the version', () => {
      const target = { doctorId: 'd2', date: '2026-12-30', start: '18:00' };
      const edit = { ...target, typeId: 't2', slots: 1 };
      expect(sent(api.editAppointment('a1', 2, edit))).toEqual(
        write('PUT appointments/a1', edit, '"2"'),
      );
      expect(sent(api.checkIn('a1', 2))).toEqual(
        write('POST appointments/a1/check-in', null, '"2"'),
      );
      expect(sent(api.cancelAppointment('a1', 2, 'PATIENT_REQUEST'))).toEqual(
        write('POST appointments/a1/cancel', { reason: 'PATIENT_REQUEST' }, '"2"'),
      );
      expect(sent(api.moveAppointment('a1', 2, target))).toEqual(
        write('POST appointments/a1/move', target, '"2"'),
      );
    });

    it('lists with the whole query in the body', () => {
      const query = {
        centerId: 'c1',
        from: '2026-12-01',
        to: '2026-12-31',
        doctorIds: ['d1'],
        statuses: ['CANCELLED' as const],
        patient: { nameAr: 'عمر' },
        page: 0,
        size: 20,
      };
      expect(sent(api.listAppointments(query))).toEqual(write('POST appointments/list', query));
    });

    it('has no way to delete an appointment', () => {
      const names = Object.getOwnPropertyNames(HttpSchedulerApi.prototype);
      expect(names.filter((name) => /delete|remove.*appointment/i.test(name))).toEqual([]);
    });
  });
});

describe('appointmentErrorOf', () => {
  const error = (status: number, code?: string) =>
    new HttpErrorResponse({ status, error: code ? { code } : null });

  it('knows each refusal by status and code', () => {
    expect(
      Object.values(APPOINTMENT_ERRORS).map((code) => [code, appointmentErrorStatus(code)]),
    ).toEqual([
      ['appointment.slot-taken', 409],
      ['appointment.patient-overlap', 409],
      ['appointment.status-changed', 409],
      ['appointment.not-bookable', 422],
      ['appointment.patient-inactive', 422],
    ]);
    for (const code of Object.values(APPOINTMENT_ERRORS)) {
      const refused = error(appointmentErrorStatus(code), code);
      expect(appointmentErrorOf(refused)).toBe(code);
      expect(appointmentErrorKey(refused)).toBe(`errors.${code}`);
    }
  });

  it('a 412 is a stale version, whatever its code', () => {
    expect(appointmentErrorOf(error(412))).toBe('common.precondition-failed');
    expect(appointmentErrorKey(error(412, 'x'))).toBe('errors.common.precondition-failed');
  });

  it('is null for any other error', () => {
    expect(appointmentErrorOf(error(409, 'schedule.has-appointments'))).toBeNull();
    expect(appointmentErrorOf(error(422, 'appointment.slot-taken'))).toBeNull();
    expect(appointmentErrorOf(error(500))).toBeNull();
    expect(appointmentErrorKey(new Error('x'))).toBeNull();
  });
});

describe('affectedCountOf', () => {
  const error = (status: number, body: unknown) => new HttpErrorResponse({ status, error: body });
  const refused = { code: 'schedule.has-appointments', affectedCount: 4 };

  it('reads the count of a refused change', () => {
    expect(affectedCountOf(error(409, refused))).toBe(4);
    expect(affectedCountOf(error(409, JSON.stringify(refused)))).toBe(4);
  });

  it('is null for any other error', () => {
    expect(affectedCountOf(error(409, { code: 'common.conflict' }))).toBeNull();
    expect(affectedCountOf(error(500, null))).toBeNull();
    expect(affectedCountOf(new Error('x'))).toBeNull();
  });
});
