import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable } from 'rxjs';

import { HttpSchedulerApi } from './http-scheduler-api';
import { affectedCountOf } from './scheduler-errors';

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
