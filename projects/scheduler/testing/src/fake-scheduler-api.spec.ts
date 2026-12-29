import { HttpErrorResponse } from '@angular/common/http';
import {
  AppointmentSearchRequest,
  DoctorDay,
  Schedule,
  addDays,
  affectedCountOf,
  datesBetween,
  weekRange,
} from '@clingrove/scheduler';
import { Observable, firstValueFrom } from 'rxjs';

import { FAKE_EMPTY_CENTER } from './fake-data';
import { FakeSchedulerApi } from './fake-scheduler-api';

const CENTER = 'c1';
/** A Tuesday. */
const TODAY = '2026-12-29';
const NAMES = /patientName|Omar|عمر/;

describe('FakeSchedulerApi', () => {
  const create = (roles: string[], today = TODAY) =>
    new FakeSchedulerApi({ viewer: () => ({ roles }), delayMs: 0, today });
  const get = <T>(call: Observable<T>) => firstValueFrom(call);
  const twoWeeks = (api: FakeSchedulerApi, today = TODAY) =>
    get(api.schedule(CENTER, addDays(today, -4), addDays(today, 9)));
  const dayOf = (schedule: Schedule, doctorId: string, date: string) =>
    schedule.days.find((day) => day.doctorId === doctorId && day.date === date) as DoctorDay;

  async function errorOf(call: Observable<unknown>): Promise<HttpErrorResponse> {
    try {
      await get(call);
    } catch (error) {
      return error as HttpErrorResponse;
    }
    throw new Error('The call did not fail');
  }

  it('answers with the shape of the contract example', async () => {
    const schedule = await twoWeeks(create(['RECEPTIONIST']));
    expect(dayOf(schedule, 'sara', TODAY)).toEqual({
      doctorId: 'sara',
      date: TODAY,
      state: 'WORKING',
      periods: [
        { from: '10:00', to: '14:00' },
        { from: '18:00', to: '21:00' },
      ],
      slotMinutes: 30,
      bookedCount: 1,
      freeCount: 13,
      appointments: [
        {
          id: 'a1',
          start: '10:00',
          end: '10:30',
          patientNameAr: 'عمر خالد',
          patientNameEn: 'Omar Khaled',
          status: 'BOOKED',
          needsRebooking: false,
        },
      ],
    });
  });

  it('has every case, whatever weekday today is', async () => {
    for (const today of datesBetween('2026-12-26', '2027-01-01')) {
      const schedule = await twoWeeks(create(['RECEPTIONIST'], today), today);
      const { days } = schedule;
      expect(days.length)
        .withContext(today)
        .toBe(schedule.doctors.length * 14);
      expect(new Set(days.map((day) => day.state)))
        .withContext(today)
        .toEqual(new Set(['WORKING', 'OFF', 'CENTER_CLOSED', 'ABSENT', 'HOURS_NOT_SET']));
      const full = days.filter((day) => day.state === 'WORKING' && day.freeCount === 0);
      expect(full.length).withContext(today).toBe(1);
      const appointments = days.flatMap((day) => day.appointments ?? []);
      expect(appointments.filter((item) => item.needsRebooking).length)
        .withContext(today)
        .toBe(2);
      expect(appointments.some((item) => item.status === 'ARRIVED'))
        .withContext(today)
        .toBeTrue();
      expect(appointments.some((item) => item.end === '24:00'))
        .withContext(today)
        .toBeTrue();
      // The appointments of the absent doctor and of the one who left are outside working hours.
      expect(days.filter((day) => day.state !== 'WORKING' && day.bookedCount > 0).length)
        .withContext(today)
        .toBe(2);
      expect(days.some((day) => day.date > today && day.appointments?.[0]?.status === 'ARRIVED'))
        .withContext(today)
        .toBeFalse();
    }
  });

  it('a center without hours has HOURS_NOT_SET on every day', async () => {
    const api = create(['RECEPTIONIST']);
    expect((await get(api.centerConfig(FAKE_EMPTY_CENTER))).days).toBeNull();
    const { from, to } = weekRange(TODAY);
    const { days } = await get(api.schedule(FAKE_EMPTY_CENTER, from, to));
    expect(days.every((day) => day.state === 'HOURS_NOT_SET')).toBeTrue();
  });

  describe('roles', () => {
    it('org admin: counts and busy times, no appointments field and no name anywhere', async () => {
      const schedule = await twoWeeks(create(['ORG_ADMIN']));
      expect(schedule.days.some((day) => 'appointments' in day)).toBeFalse();
      expect(JSON.stringify(schedule)).not.toMatch(NAMES);
      expect(dayOf(schedule, 'sara', TODAY)).toEqual(
        jasmine.objectContaining({
          bookedCount: 1,
          freeCount: 13,
          busyPeriods: [{ from: '10:00', to: '10:30' }],
        }),
      );
    });

    for (const roles of [['ORG_ADMIN'], ['ORG_ADMIN', 'DOCTOR']]) {
      it(`${roles.join(' + ')}: no patient name for other doctors`, async () => {
        const others = ({ days }: Schedule) => days.filter((day) => day.doctorId !== 'sara');
        const names = others(await twoWeeks(create(['RECEPTIONIST'])))
          .flatMap((day) => day.appointments ?? [])
          .flatMap((item) => [item.patientNameAr, item.patientNameEn]);
        expect(names.length).toBeGreaterThan(0);

        const received = others(await twoWeeks(create(roles)));
        expect(received.some((day) => day.bookedCount > 0)).toBeTrue();
        expect(received.some((day) => 'appointments' in day)).toBeFalse();
        const json = JSON.stringify(received);
        expect(names.filter((name) => json.includes(name))).toEqual([]);
      });
    }

    it('doctor: only their own days, with appointments', async () => {
      const schedule = await twoWeeks(create(['DOCTOR']));
      expect(schedule.doctors.map((doctor) => doctor.id)).toEqual(['sara']);
      expect(
        schedule.days.every((day) => day.doctorId === 'sara' && !!day.appointments),
      ).toBeTrue();
      expect(schedule.days.some((day) => 'busyPeriods' in day)).toBeFalse();
    });

    it('both: counts for everyone, appointments only on their own days', async () => {
      const schedule = await twoWeeks(create(['DOCTOR', 'ORG_ADMIN']));
      expect(schedule.doctors.length).toBe(6);
      for (const day of schedule.days) {
        expect('appointments' in day).toBe(day.doctorId === 'sara');
        expect('busyPeriods' in day).toBe(day.doctorId !== 'sara');
      }
    });

    it('any other role is refused', async () => {
      expect((await errorOf(twoWeeksCall(create(['CENTER_ADMIN'])))).status).toBe(403);
    });

    const twoWeeksCall = (api: FakeSchedulerApi) => api.schedule(CENTER, TODAY, TODAY);

    it('search: a receptionist, upcoming, own centers, the last three digits only', async () => {
      const search = (request: AppointmentSearchRequest, roles = ['RECEPTIONIST']) =>
        new FakeSchedulerApi({
          viewer: () => ({ roles, centerIds: [CENTER, 'c2'] }),
          delayMs: 0,
          today: TODAY,
        }).searchAppointments(request);
      const found = await get(search({ mobile: '01900000101' }));
      expect(found.map((item) => [item.centerId, item.id, item.mobileLast3])).toEqual([
        [CENTER, 'a1', '101'],
        ['c2', 'a1', '101'],
      ]);
      expect(JSON.stringify(found)).not.toContain('01900000');

      expect((await get(search({ nameAr: 'عمر' }))).length).toBeGreaterThan(0);
      // One of the two bookings of this patient is in the past.
      const upcoming = await get(search({ nameEn: 'ziad' }));
      expect(upcoming.map((item) => item.id)).toEqual(['a11', 'a11']);

      expect(await get(create(['RECEPTIONIST']).searchAppointments({ nameEn: 'omar' }))).toEqual(
        [],
      );
      for (const role of ['DOCTOR', 'ORG_ADMIN']) {
        expect((await errorOf(search({ nameEn: 'omar' }, [role]))).status).toBe(403);
      }
    });
  });

  describe('changes', () => {
    it('a save raises the version; the old one is then stale', async () => {
      const api = create(['ORG_ADMIN']);
      const hours = await get(api.doctorHours('mona', CENTER));
      const days = Array.from({ length: 7 }, () => [{ from: '12:00', to: '13:00' }]);
      const saved = await get(api.saveDoctorHours({ ...hours, days }));
      expect(saved.version).toBe(hours.version + 1);
      expect(await get(api.doctorHours('mona', CENTER))).toEqual(saved);
      expect(dayOf(await twoWeeks(api), 'mona', TODAY).freeCount).toBe(2);
      expect((await errorOf(api.saveDoctorHours({ ...hours, days }))).status).toBe(412);
    });

    it('changes that booked appointments depend on are refused with the count', async () => {
      const api = create(['ORG_ADMIN']);
      const booked = (await twoWeeks(api)).days
        .filter((day) => day.date === TODAY)
        .reduce((sum, day) => sum + day.bookedCount, 0);
      expect(affectedCountOf(await errorOf(api.addClosedDate(CENTER, TODAY)))).toBe(booked);

      const hours = await get(api.doctorHours('sara', CENTER));
      const off = Array.from({ length: 7 }, () => []);
      expect(affectedCountOf(await errorOf(api.saveDoctorHours({ ...hours, days: off })))).toBe(3);
      expect(await get(api.doctorHours('sara', CENTER))).toEqual(hours);
    });

    it('invalid hours are a field error', async () => {
      const api = create(['ORG_ADMIN']);
      const config = await get(api.centerConfig(CENTER));
      const overnight = Array.from({ length: 7 }, () => [{ from: '22:00', to: '02:00' }]);
      const error = await errorOf(api.saveCenterConfig({ ...config, days: overnight }));
      expect(error.status).toBe(400);
      expect(error.error.errors[0].field).toBe('days');
    });

    it('closed dates are added and removed', async () => {
      const api = create(['ORG_ADMIN']);
      const [seeded] = await get(api.closedDates(CENTER));
      const date = addDays(seeded.date, 30);
      await get(api.addClosedDate(CENTER, date));
      expect(await get(api.closedDates(CENTER))).toEqual([seeded, { centerId: CENTER, date }]);
      await get(api.removeClosedDate(CENTER, date));
      expect(await get(api.closedDates(CENTER))).toEqual([seeded]);
    });

    it('an absence marks the appointments for rebooking until it is removed', async () => {
      const api = create(['RECEPTIONIST']);
      const today = async () => dayOf(await twoWeeks(api), 'sara', TODAY);
      const absence = { doctorId: 'sara', centerId: CENTER, date: TODAY };
      const before = (await get(api.rebooking(CENTER))).count;
      expect(await get(api.addAbsence(absence))).toEqual(absence);
      expect((await get(api.rebooking(CENTER))).count).toBe(before + 1);
      // Only that day, and only that center.
      expect(dayOf(await twoWeeks(api), 'sara', addDays(TODAY, 1)).state).not.toBe('ABSENT');
      const [elsewhere] = (await get(api.schedule('c2', TODAY, TODAY))).days;
      expect(elsewhere.state).toBe('WORKING');
      expect((await today()).state).toBe('ABSENT');
      expect((await today()).appointments?.[0].needsRebooking).toBeTrue();
      await get(api.removeAbsence(absence));
      expect((await today()).state).toBe('WORKING');
      expect((await today()).appointments?.[0].needsRebooking).toBeFalse();
    });

    it('an absence is refused for a past date, a doctor, and another center', async () => {
      const absence = { doctorId: 'sara', centerId: CENTER, date: TODAY };
      const past = { ...absence, date: addDays(TODAY, -1) };
      expect((await errorOf(create(['ORG_ADMIN']).addAbsence(past))).status).toBe(400);
      expect((await errorOf(create(['DOCTOR']).addAbsence(absence))).status).toBe(403);
      expect((await errorOf(create(['DOCTOR']).rebooking(CENTER))).status).toBe(403);
      const viewer = (role: string) =>
        new FakeSchedulerApi({
          viewer: () => ({ roles: [role], centerIds: ['c2'] }),
          delayMs: 0,
          today: TODAY,
        });
      expect((await errorOf(viewer('RECEPTIONIST').addAbsence(absence))).status).toBe(403);
      expect(await get(viewer('ORG_ADMIN').addAbsence(absence))).toEqual(absence);
      expect((await errorOf(create(['ORG_ADMIN']).removeAbsence(absence))).status).toBe(404);
    });

    it('rebooking: reasons and names for a receptionist, the count only for an org admin', async () => {
      const { count, appointments } = await get(create(['RECEPTIONIST']).rebooking(CENTER));
      expect(count).toBe(2);
      expect(appointments!.map((item) => [item.doctorId, item.reason]).sort()).toEqual([
        ['hany', 'ABSENT'],
        ['tamer', 'INACTIVE'],
      ]);
      expect(await get(create(['ORG_ADMIN']).rebooking(CENTER))).toEqual({ count: 2 });
    });

    it('what a caller does to an answer does not change the stored data', async () => {
      const api = create(['ORG_ADMIN']);
      (await get(api.centerConfig(CENTER))).days?.pop();
      expect((await get(api.centerConfig(CENTER))).days?.length).toBe(7);
    });
  });

  it('failNext fails one call', async () => {
    const api = create(['ORG_ADMIN']);
    const statuses = {
      network: 0,
      server: 500,
      forbidden: 403,
      stale: 412,
      'has-appointments': 409,
    } as const;
    for (const [failure, status] of Object.entries(statuses)) {
      api.failNext(failure as keyof typeof statuses);
      expect((await errorOf(api.centerConfig(CENTER))).status).toBe(status);
      expect((await get(api.centerConfig(CENTER))).centerId).toBe(CENTER);
    }
  });
});
