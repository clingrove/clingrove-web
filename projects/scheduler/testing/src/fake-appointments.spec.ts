import { HttpErrorResponse } from '@angular/common/http';
import {
  AppointmentDetails,
  AppointmentListQuery,
  BookAppointment,
  DoctorDay,
  addDays,
  appointmentErrorKey,
} from '@clingrove/scheduler';
import { Observable, firstValueFrom } from 'rxjs';

import {
  FAKE_FREE_PATIENT,
  FAKE_INACTIVE_PATIENT,
  FAKE_PROVISIONAL_PATIENT,
  FakePatients,
} from './fake-data';
import { FakePatientLookup } from './fake-patient-lookup';
import { FakeFailure, FakeSchedulerApi, FakeViewer } from './fake-scheduler-api';

const CENTER = 'c1';
/** A Tuesday: sara works 10:00 to 14:00 and 18:00 to 21:00, with `a1` at 10:00. */
const TODAY = '2026-12-29';
const TOMORROW = '2026-12-30';

describe('FakeSchedulerApi appointments', () => {
  const create = (roles: string[], viewer: Partial<FakeViewer> = {}, patients?: FakePatients) =>
    new FakeSchedulerApi({
      viewer: () => ({ roles, centerIds: [CENTER], ...viewer }),
      delayMs: 0,
      today: TODAY,
      patients,
    });
  const get = <T>(call: Observable<T>) => firstValueFrom(call);
  const booking = (changes: Partial<BookAppointment> = {}): BookAppointment => ({
    centerId: CENTER,
    doctorId: 'sara',
    date: TODAY,
    start: '11:00',
    typeId: 'new-visit',
    slots: 1,
    patientId: FAKE_FREE_PATIENT,
    walkIn: false,
    ...changes,
  });
  const query = (changes: Partial<AppointmentListQuery> = {}): AppointmentListQuery => ({
    centerId: CENTER,
    from: TODAY,
    to: TODAY,
    doctorIds: [],
    statuses: [],
    page: 0,
    size: 50,
    ...changes,
  });
  const dayOf = async (api: FakeSchedulerApi, doctorId: string, date = TODAY) =>
    (await get(api.schedule(CENTER, date, date))).days.find(
      (day) => day.doctorId === doctorId,
    ) as DoctorDay;
  const ids = (items: AppointmentDetails[]) => items.map((item) => item.id);

  async function errorOf(call: Observable<unknown>): Promise<[number, string]> {
    try {
      await get(call);
    } catch (error) {
      const response = error as HttpErrorResponse;
      return [response.status, response.error.code];
    }
    throw new Error('The call did not fail');
  }

  describe('types', () => {
    it('start as New visit 1, Follow-up 1, Procedure 2 and one inactive type', async () => {
      const types = await get(create(['RECEPTIONIST']).appointmentTypes());
      expect(types.map((type) => [type.nameEn, type.slots, type.active])).toEqual([
        ['New visit', 1, true],
        ['Follow-up', 1, true],
        ['Procedure', 2, true],
        ['Home visit', 1, false],
      ]);
    });

    it('an org admin adds and saves them, with the version', async () => {
      const api = create(['ORG_ADMIN']);
      const type = { nameAr: 'استشارة', nameEn: 'Consultation', slots: 3, active: true };
      const added = await get(api.addAppointmentType(type));
      expect(added).toEqual({ ...type, id: 'type-5', version: 1 });
      const saved = await get(api.saveAppointmentType({ ...added, slots: 4 }));
      expect([saved.slots, saved.version]).toEqual([4, 2]);
      expect(await errorOf(api.saveAppointmentType(added))).toEqual([
        412,
        'common.precondition-failed',
      ]);
      expect((await get(api.appointmentTypes())).length).toBe(5);
    });

    it('a length is 1 to 4 slots; nobody else changes types', async () => {
      const type = { nameAr: 'استشارة', nameEn: 'Consultation', slots: 5, active: true };
      expect(await errorOf(create(['ORG_ADMIN']).addAppointmentType(type))).toEqual([
        400,
        'common.validation',
      ]);
      expect(
        await errorOf(create(['RECEPTIONIST']).addAppointmentType({ ...type, slots: 1 })),
      ).toEqual([403, 'common.forbidden']);
    });
  });

  describe('booking', () => {
    it('a 2-slot appointment ends two slots later and uses two free slots', async () => {
      const api = create(['RECEPTIONIST']);
      const before = await dayOf(api, 'sara');
      const booked = await get(api.bookAppointment(booking({ typeId: 'procedure', slots: 2 })));
      expect(booked).toEqual({
        id: 'b1',
        centerId: CENTER,
        doctorId: 'sara',
        date: TODAY,
        start: '11:00',
        end: '12:00',
        slots: 2,
        typeId: 'procedure',
        patientId: FAKE_FREE_PATIENT,
        patientNameAr: 'هنا عادل',
        patientNameEn: 'Hana Adel',
        patientStatus: 'REGISTERED',
        mobileLast3: '115',
        status: 'BOOKED',
        walkIn: false,
        needsRebooking: false,
        version: 1,
      });
      const after = await dayOf(api, 'sara');
      expect([before.bookedCount, before.freeCount]).toEqual([1, 13]);
      expect([after.bookedCount, after.freeCount]).toEqual([2, 11]);
      expect(after.appointments?.map((item) => [item.id, item.start, item.end])).toEqual([
        ['a1', '10:00', '10:30'],
        ['b1', '11:00', '12:00'],
      ]);
      expect(await get(api.appointment('b1'))).toEqual(booked);
    });

    it('a provisional patient and a walk-in can be booked', async () => {
      const booked = await get(
        create(['RECEPTIONIST']).bookAppointment(
          booking({ patientId: FAKE_PROVISIONAL_PATIENT, walkIn: true }),
        ),
      );
      expect([booked.patientStatus, booked.walkIn]).toEqual(['PROVISIONAL', true]);
    });

    it('409 slot-taken: one patient per slot, also for part of a longer appointment', async () => {
      const api = create(['RECEPTIONIST']);
      const taken = [409, 'appointment.slot-taken'];
      expect(await errorOf(api.bookAppointment(booking({ start: '10:00' })))).toEqual(taken);
      await get(api.bookAppointment(booking({ start: '11:00', slots: 2 })));
      const other = { patientId: FAKE_PROVISIONAL_PATIENT };
      expect(await errorOf(api.bookAppointment(booking({ ...other, start: '11:30' })))).toEqual(
        taken,
      );
      expect(
        await errorOf(api.bookAppointment(booking({ ...other, start: '10:30', slots: 2 }))),
      ).toEqual(taken);
    });

    it('409 patient-overlap: the patient is with another doctor at that time', async () => {
      // p1 has a1 with sara at 10:00.
      const overlap = booking({ doctorId: 'karim', start: '10:00', patientId: 'p1' });
      expect(await errorOf(create(['RECEPTIONIST']).bookAppointment(overlap))).toEqual([
        409,
        'appointment.patient-overlap',
      ]);
    });

    it('422 not-bookable: outside the hours, across the break, off, absent, past, inactive type', async () => {
      const api = create(['RECEPTIONIST']);
      const refused: Partial<BookAppointment>[] = [
        { start: '09:30' },
        { start: '10:15' },
        { start: '13:30', slots: 2 },
        { start: '20:30', slots: 2 },
        { date: '2026-12-28' },
        { date: '2027-01-11' },
        { doctorId: 'hany', date: TOMORROW },
        { doctorId: 'tamer', date: TOMORROW, start: '18:30' },
        { doctorId: 'mona' },
        { typeId: 'home-visit' },
      ];
      for (const changes of refused) {
        expect(await errorOf(api.bookAppointment(booking(changes))))
          .withContext(JSON.stringify(changes))
          .toEqual([422, 'appointment.not-bookable']);
      }
    });

    it('422 patient-inactive', async () => {
      const inactive = booking({ patientId: FAKE_INACTIVE_PATIENT });
      expect(await errorOf(create(['RECEPTIONIST']).bookAppointment(inactive))).toEqual([
        422,
        'appointment.patient-inactive',
      ]);
    });

    it('bad values are a 400, an unknown patient a 404', async () => {
      const api = create(['RECEPTIONIST']);
      const invalid = [400, 'common.validation'];
      expect(await errorOf(api.bookAppointment(booking({ slots: 5 })))).toEqual(invalid);
      expect(await errorOf(api.bookAppointment(booking({ start: '25:00' })))).toEqual(invalid);
      expect(await errorOf(api.bookAppointment(booking({ date: '2026-02-30' })))).toEqual(invalid);
      expect(await errorOf(api.bookAppointment(booking({ patientId: 'nobody' })))).toEqual([
        404,
        'common.not-found',
      ]);
    });
  });

  describe('changes', () => {
    it('check-in: BOOKED to ARRIVED, also for a provisional patient', async () => {
      const api = create(['RECEPTIONIST']);
      const arrived = await get(api.checkIn('a1', 1));
      expect([arrived.status, arrived.version]).toEqual(['ARRIVED', 2]);
      // a2 is of p2, a provisional patient; a3 of p3, an inactive one.
      expect((await get(api.checkIn('a2', 1))).patientStatus).toBe('PROVISIONAL');
      expect(await errorOf(api.checkIn('a3', 1))).toEqual([422, 'appointment.patient-inactive']);
    });

    it('412 for a stale version, 409 status-changed when no longer booked', async () => {
      const api = create(['RECEPTIONIST']);
      expect(await errorOf(api.checkIn('a1', 7))).toEqual([412, 'common.precondition-failed']);
      await get(api.checkIn('a1', 1));
      const changed = [409, 'appointment.status-changed'];
      const target = { doctorId: 'sara', date: TODAY, start: '12:00' };
      expect(await errorOf(api.checkIn('a1', 2))).toEqual(changed);
      expect(await errorOf(api.cancelAppointment('a1', 2, 'OTHER'))).toEqual(changed);
      expect(await errorOf(api.moveAppointment('a1', 2, target))).toEqual(changed);
      expect(
        await errorOf(api.editAppointment('a1', 2, { ...target, typeId: 'follow-up', slots: 1 })),
      ).toEqual(changed);
    });

    it('cancel: off the schedule, its slot free again, in the list only when asked for', async () => {
      const api = create(['RECEPTIONIST']);
      const cancelled = await get(api.cancelAppointment('a1', 1, 'PATIENT_REQUEST'));
      expect([cancelled.status, cancelled.cancelReason, cancelled.version]).toEqual([
        'CANCELLED',
        'PATIENT_REQUEST',
        2,
      ]);
      const day = await dayOf(api, 'sara');
      expect([day.bookedCount, day.freeCount, day.appointments]).toEqual([0, 14, []]);
      const sara = { doctorIds: ['sara'] };
      expect((await get(api.listAppointments(query(sara)))).items).toEqual([]);
      expect(
        (await get(api.listAppointments(query({ ...sara, statuses: ['CANCELLED'] })))).items,
      ).toEqual([cancelled]);
      expect(await get(api.searchAppointments({ mobile: '01900000101' }))).toEqual([]);
      const again = await get(api.bookAppointment(booking({ start: '10:00', patientId: 'p1' })));
      expect(again.cancelReason).toBeUndefined();
      expect(await errorOf(api.cancelAppointment(again.id, 1, 'x' as never))).toEqual([
        400,
        'common.validation',
      ]);
    });

    it('move keeps type and length; edit changes them, in the place it already has too', async () => {
      const api = create(['RECEPTIONIST']);
      const moved = await get(
        api.moveAppointment('a1', 1, { doctorId: 'karim', date: TODAY, start: '10:00' }),
      );
      expect([moved.doctorId, moved.end, moved.typeId, moved.slots, moved.version]).toEqual([
        'karim',
        '10:30',
        'new-visit',
        1,
        2,
      ]);
      expect((await dayOf(api, 'sara')).freeCount).toBe(14);
      // a5 is with karim at 09:00.
      expect(
        await errorOf(
          api.moveAppointment('a1', 2, { doctorId: 'karim', date: TODAY, start: '09:00' }),
        ),
      ).toEqual([409, 'appointment.slot-taken']);
      const longer = await get(
        api.editAppointment('a1', 2, {
          doctorId: 'karim',
          date: TODAY,
          start: '10:00',
          typeId: 'procedure',
          slots: 2,
        }),
      );
      expect([longer.end, longer.typeId, longer.version]).toEqual(['11:00', 'procedure', 3]);
      const karim = await dayOf(api, 'karim');
      expect([karim.bookedCount, karim.freeCount]).toEqual([3, 8]);
    });

    it('a move away from an absence ends "needs rebooking"', async () => {
      const api = create(['RECEPTIONIST']);
      // a13 is with hany tomorrow, when he is absent.
      expect((await get(api.appointment('a13'))).needsRebooking).toBe(true);
      const moved = await get(
        api.moveAppointment('a13', 1, { doctorId: 'hany', date: TODAY, start: '12:00' }),
      );
      expect(moved.needsRebooking).toBe(false);
      expect((await get(api.rebooking(CENTER))).count).toBe(1);
    });
  });

  describe('roles', () => {
    const twoWeeks = { from: addDays(TODAY, -4), to: addDays(TODAY, 9) };

    it('receptionist: everything in own centers, nothing of another', async () => {
      const api = create(['RECEPTIONIST']);
      const page = await get(api.listAppointments(query(twoWeeks)));
      expect(page.totalElements).toBe(14);
      expect((await get(api.listAppointments(query({ centerId: 'c2' })))).items).toEqual([]);
      expect(await errorOf(api.bookAppointment(booking({ centerId: 'c2' })))).toEqual([
        403,
        'common.forbidden',
      ]);
    });

    it('doctor: only their own appointments, and no changes', async () => {
      const api = create(['DOCTOR']);
      const page = await get(api.listAppointments(query(twoWeeks)));
      expect(ids(page.items)).toEqual(['a1', 'a2', 'a3']);
      expect(page.items.every((item) => item.doctorId === 'sara')).toBe(true);
      expect((await get(api.listAppointments(query({ doctorIds: ['karim'] })))).items).toEqual([]);
      expect((await get(api.appointment('a1'))).patientNameEn).toBe('Omar Khaled');
      const forbidden = [403, 'common.forbidden'];
      expect(await errorOf(api.appointment('a5'))).toEqual(forbidden);
      expect(await errorOf(api.bookAppointment(booking()))).toEqual(forbidden);
      expect(await errorOf(api.checkIn('a1', 1))).toEqual(forbidden);
    });

    it('org admin: 403, never a name; as a doctor too, only their own', async () => {
      const api = create(['ORG_ADMIN']);
      const forbidden = [403, 'common.forbidden'];
      expect(await errorOf(api.listAppointments(query()))).toEqual(forbidden);
      expect(await errorOf(api.appointment('a1'))).toEqual(forbidden);
      expect(await errorOf(api.cancelAppointment('a1', 1, 'OTHER'))).toEqual(forbidden);
      const both = create(['ORG_ADMIN', 'DOCTOR'], { doctorId: 'karim' });
      const page = await get(both.listAppointments(query(twoWeeks)));
      expect(ids(page.items)).toEqual(['a4', 'a5', 'a6']);
      expect(await errorOf(both.appointment('a1'))).toEqual(forbidden);
    });
  });

  describe('list', () => {
    it('is paged, soonest first', async () => {
      const api = create(['RECEPTIONIST']);
      const first = await get(api.listAppointments(query({ size: 5 })));
      const second = await get(api.listAppointments(query({ size: 5, page: 1 })));
      expect([first.page, first.size, first.totalElements, first.totalPages]).toEqual([0, 5, 9, 2]);
      expect(ids([...first.items, ...second.items])).toEqual([
        'a5',
        'a7',
        'a8',
        'a9',
        'a1',
        'a10',
        'a11',
        'a12',
        'a6',
      ]);
    });

    it('filters by doctor, status, rebooking and patient', async () => {
      const api = create(['RECEPTIONIST']);
      const list = async (changes: Partial<AppointmentListQuery>) =>
        ids((await get(api.listAppointments(query(changes)))).items);
      expect(await list({ doctorIds: ['sara', 'karim'] })).toEqual(['a5', 'a1', 'a6']);
      expect(await list({ statuses: ['ARRIVED'] })).toEqual(['a5']);
      expect(await list({ to: addDays(TODAY, 9), needsRebooking: true })).toEqual(['a13', 'a14']);
      expect(await list({ patient: { nameEn: 'omar' } })).toEqual(['a8', 'a1']);
      expect(await list({ patient: { mobile: '0000101' } })).toEqual(['a1']);
    });

    it('takes up to 31 days', async () => {
      const api = create(['RECEPTIONIST']);
      const invalid = [400, 'common.validation'];
      await get(api.listAppointments(query({ from: '2026-12-01', to: '2026-12-31' })));
      expect(
        await errorOf(api.listAppointments(query({ from: '2026-12-01', to: '2027-01-01' }))),
      ).toEqual(invalid);
      expect(await errorOf(api.listAppointments(query({ to: '2026-12-28' })))).toEqual(invalid);
      expect(await errorOf(api.listAppointments(query({ size: 0 })))).toEqual(invalid);
    });
  });

  it('failNext triggers each appointment error, with a message key', async () => {
    const api = create(['RECEPTIONIST']);
    const failures: [FakeFailure, number, string][] = [
      ['slot-taken', 409, 'appointment.slot-taken'],
      ['patient-overlap', 409, 'appointment.patient-overlap'],
      ['status-changed', 409, 'appointment.status-changed'],
      ['not-bookable', 422, 'appointment.not-bookable'],
      ['patient-inactive', 422, 'appointment.patient-inactive'],
      ['stale', 412, 'common.precondition-failed'],
    ];
    for (const [failure, status, code] of failures) {
      api.failNext(failure);
      const error = await get(api.bookAppointment(booking())).catch((caught) => caught);
      expect([error.status, error.error.code]).toEqual([status, code]);
      expect(appointmentErrorKey(error)).toBe(`errors.${code}`);
    }
    expect((await get(api.bookAppointment(booking()))).id).toBe('b1');
  });

  describe('FakePatientLookup', () => {
    const lookupOf = (roles: string[], patients = new FakePatients(), centerIds?: string[]) =>
      new FakePatientLookup({ patients, viewer: () => ({ roles, centerIds }), delayMs: 0 });

    it('finds registered, provisional and inactive patients, without the full mobile', async () => {
      const lookup = lookupOf(['RECEPTIONIST']);
      const statusOf = async (mobile: string) => (await get(lookup.search({ mobile })))[0].status;
      expect(await get(lookup.search({ mobile: '01900000116' }))).toEqual([
        {
          id: FAKE_PROVISIONAL_PATIENT,
          nameAr: 'سليم رامي',
          nameEn: 'Selim Ramy',
          status: 'PROVISIONAL',
          mobileLast3: '116',
        },
      ]);
      expect(await statusOf('01900000115')).toBe('REGISTERED');
      expect(await statusOf('01900000117')).toBe('INACTIVE');
      expect((await get(lookup.search({ nameEn: 'hana' }))).map((item) => item.id)).toEqual([
        FAKE_FREE_PATIENT,
      ]);
      expect((await get(lookup.search({ nameAr: 'هنا' }))).length).toBe(1);
      expect(await get(lookup.search({ nameEn: ' ' }))).toEqual([]);
    });

    it('takes one key, from a receptionist or a doctor', async () => {
      const two = { mobile: '019', nameEn: 'hana' };
      expect(await errorOf(lookupOf(['RECEPTIONIST']).search(two))).toEqual([
        400,
        'patient.search-one-key',
      ]);
      expect((await get(lookupOf(['DOCTOR']).search({ nameEn: 'hana' }))).length).toBe(1);
      expect(await errorOf(lookupOf(['ORG_ADMIN']).search({ nameEn: 'hana' }))).toEqual([
        403,
        'common.forbidden',
      ]);
    });

    it('a provisional patient it adds can be booked by the scheduler fake', async () => {
      const patients = new FakePatients();
      const lookup = lookupOf(['RECEPTIONIST'], patients, [CENTER]);
      const added = await get(
        lookup.createProvisional({ nameEn: 'Adam Fathy', mobile: '01900000999', centerId: CENTER }),
      );
      expect(added).toEqual({
        id: 'p18',
        nameAr: '',
        nameEn: 'Adam Fathy',
        status: 'PROVISIONAL',
        mobileLast3: '999',
      });
      const booked = await get(
        create(['RECEPTIONIST'], {}, patients).bookAppointment(booking({ patientId: added.id })),
      );
      expect([booked.patientNameEn, booked.patientStatus]).toEqual(['Adam Fathy', 'PROVISIONAL']);
    });

    it('refuses a bad mobile, no name, another center and another role', async () => {
      const lookup = lookupOf(['RECEPTIONIST'], new FakePatients(), [CENTER]);
      const patient = { nameAr: 'آدم فتحي', mobile: '01900000999', centerId: CENTER };
      const codeOf = async (changes: object) =>
        (await errorOf(lookup.createProvisional({ ...patient, ...changes })))[1];
      expect(await codeOf({ mobile: '0223456789' })).toBe('patient.mobile-invalid');
      expect(await codeOf({ nameAr: ' ' })).toBe('patient.validation');
      expect(await codeOf({ centerId: 'c2' })).toBe('patient.center-forbidden');
      expect(await errorOf(lookupOf(['DOCTOR']).createProvisional(patient))).toEqual([
        403,
        'common.forbidden',
      ]);
    });
  });
});
