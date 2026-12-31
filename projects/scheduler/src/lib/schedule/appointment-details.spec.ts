import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { ToastService } from '@clingrove/ui';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { firstValueFrom, of, throwError } from 'rxjs';

import {
  FAKE_PROVISIONAL_PATIENT,
  FakeFailure,
  FakePatients,
  FakeSchedulerApi,
} from '../../../testing/src/public-api';
import { NOW_TIME, TODAY } from '../configuration/closed-dates';
import { SCHEDULER_COMPLETE_REGISTRATION } from '../data/patient-lookup';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import {
  AppointmentDetails,
  AppointmentDetailsStatus,
  CANCEL_REASONS,
  CancelReason,
  PatientStatus,
} from '../data/scheduler.models';
import { SCHEDULER_ROUTES } from '../scheduler.routes';
import { ScheduleAccess } from './schedule-access';
import { preferencesKey } from './schedule-preferences';

/**
 * A Sunday, today. a1: sara 10:00, booked, a registered patient. a5: karim 09:00, arrived. Monday:
 * a13 with hany, who is absent, so it needs rebooking. Tuesday: a2 (a provisional patient) and a3
 * (an inactive one) with sara. Saturday, yesterday: a4 with karim, arrived.
 */
const DATE = '2026-03-01';
const CENTERS: SchedulerCenter[] = [
  { id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' },
  { id: 'dokki', nameAr: 'الدقي', nameEn: 'Dokki' },
];

const texts = (lang: string) => ({
  common: { actions: { cancel: `cancel ${lang}`, close: `close ${lang}` } },
  errors: {
    common: { 'precondition-failed': `stale ${lang}` },
    appointment: {
      'status-changed': `status changed ${lang}`,
      'patient-inactive': `patient inactive ${lang}`,
    },
  },
  scheduler: {
    schedule: {
      dayView: {
        card: '{{patient}}, {{time}}, {{doctor}}, {{status}}',
        status: { BOOKED: `booked ${lang}`, ARRIVED: `arrived ${lang}` },
      },
      weekView: { more: `+{{count}} more ${lang}` },
      find: { mobile: `ends {{digits}} ${lang}` },
      book: {
        patient: { status: { PROVISIONAL: `provisional ${lang}`, INACTIVE: `inactive ${lang}` } },
      },
      walkIn: { complete: `complete ${lang}` },
      rebooking: {
        badge: `rebook ${lang}`,
        status: '{{status}}, rebook',
        count: `{{count}} to rebook ${lang}`,
      },
      details: {
        title: `details ${lang}`,
        status: {
          BOOKED: `booked ${lang}`,
          ARRIVED: `arrived ${lang}`,
          CANCELLED: `cancelled ${lang}`,
        },
        walkIn: `walk-in ${lang}`,
        date: `date ${lang}`,
        time: `time ${lang}`,
        doctor: `doctor ${lang}`,
        cancelReason: {
          label: `reason ${lang}`,
          PATIENT_REQUEST: `patient request ${lang}`,
          DOCTOR_UNAVAILABLE: `doctor unavailable ${lang}`,
          BOOKED_BY_MISTAKE: `by mistake ${lang}`,
          OTHER: `other ${lang}`,
        },
        cancel: {
          action: `cancel appointment ${lang}`,
          keep: `keep appointment ${lang}`,
          title: `cancel? ${lang}`,
          patient: `patient ${lang}`,
          reason: `why ${lang}`,
          reasonRequired: `choose a reason ${lang}`,
          warning: `no undo ${lang}`,
          done: `cancelled toast ${lang}`,
          failed: `cancel failed ${lang}`,
        },
        loadFailed: `load failed ${lang}`,
        gone: `gone ${lang}`,
        arrive: {
          action: `arrive ${lang}`,
          title: `arrive? ${lang}`,
          message: `{{patient}} at {{time}} ${lang}`,
          done: `arrived toast ${lang}`,
          failed: `arrive failed ${lang}`,
        },
      },
    },
  },
});

describe('Appointment details', () => {
  const KEY = preferencesKey('details-user');
  let harness: RouterTestingHarness;
  let api: FakeSchedulerApi;
  let read: jasmine.Spy<SchedulerApi['appointment']>;
  let checkIn: jasmine.Spy<SchedulerApi['checkIn']>;
  let cancel: jasmine.Spy<SchedulerApi['cancelAppointment']>;
  let rebooking: jasmine.Spy<SchedulerApi['rebooking']>;
  let schedule: jasmine.Spy<SchedulerApi['schedule']>;
  let register: jasmine.Spy<(patientId: string) => void>;

  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(KEY);
  });

  async function open({
    lang = 'en' as Language,
    roles = ['RECEPTIONIST'],
    view = 'day',
    /** Changes the fake data as a receptionist, before the page reads it. */
    before = undefined as ((api: FakeSchedulerApi) => Promise<unknown>) | undefined,
  } = {}) {
    localStorage.setItem(KEY, JSON.stringify({ centerId: 'maadi', view }));
    let acting = ['RECEPTIONIST'];
    const viewer = () => ({ roles: acting, centerIds: CENTERS.map(({ id }) => id) });
    api = new FakeSchedulerApi({ viewer, delayMs: 0, today: DATE, patients: new FakePatients() });
    // The center the page shows is looked up first.
    await firstValueFrom(api.schedule('maadi', DATE, DATE));
    await before?.(api);
    acting = roles;
    read = spyOn(api, 'appointment').and.callThrough();
    checkIn = spyOn(api, 'checkIn').and.callThrough();
    cancel = spyOn(api, 'cancelAppointment').and.callThrough();
    rebooking = spyOn(api, 'rebooking').and.callThrough();
    schedule = spyOn(api, 'schedule').and.callThrough();
    register = jasmine.createSpy('register');
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: texts('ar'), en: texts('en') },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: 'ar' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        // On the route, as in the app: a dialog does not see these by itself.
        provideRouter([
          {
            path: '',
            providers: [
              { provide: SchedulerApi, useValue: api },
              { provide: SCHEDULER_CENTERS, useValue: of(CENTERS) },
              { provide: SCHEDULER_USER_ID, useValue: () => 'details-user' },
              { provide: SCHEDULER_USER_ROLES, useValue: () => roles },
              { provide: SCHEDULER_COMPLETE_REGISTRATION, useValue: register },
            ],
            children: SCHEDULER_ROUTES,
          },
        ]),
        { provide: TODAY, useValue: () => DATE },
        { provide: NOW_TIME, useValue: () => '08:00' },
      ],
    });
    TestBed.inject(LanguageService).use(lang, false);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/schedule');
    await settle();
  }

  async function settle(ms = 10) {
    for (let i = 0; i < 2; i++) {
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, ms));
    }
    await harness.fixture.whenStable();
  }

  // The dialog is in the CDK overlay, outside the page.
  const all = (id: string, root: ParentNode = document) => [
    ...root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
  ];
  const one = (id: string, root?: ParentNode) => {
    const found = all(id, root)[0];
    if (!found) {
      throw new Error(`No ${id} on the page`);
    }
    return found;
  };
  /** Without the invisible characters around a time range. */
  const clean = (value: string | null | undefined) =>
    (value ?? '')
      .replace(/[^\p{L}\p{N}\p{P}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  const text = (id: string, root?: ParentNode) => clean(all(id, root)[0]?.textContent);
  const dialog = () => document.querySelector<HTMLElement>('clg-appointment-details-dialog');
  /** The button of an appointment, in the Day or the Week view. */
  const card = (id: string) => {
    const found = document.querySelector<HTMLElement>(`button[data-appointment-id="${id}"]`);
    if (!found) {
      throw new Error(`No button for ${id}`);
    }
    return found;
  };
  /** The test ids of the buttons in the action area, in order. */
  const actions = () =>
    [...one('details-actions').querySelectorAll('button')].map((item) => item.dataset['testid']);
  const toasts = () =>
    TestBed.inject(ToastService)
      .toasts()
      .map(({ kind, messageKey }) => `${kind}: ${messageKey}`);

  async function click(element: HTMLElement) {
    element.click();
    await settle();
  }

  async function show(id: string) {
    await click(card(id));
  }

  /** Presses "Mark as arrived" and answers the question. */
  async function arrive(answer: 'confirm-ok' | 'confirm-cancel' = 'confirm-ok') {
    await click(one('details-arrive'));
    await click(one(answer));
  }

  const walkIn = (fake: FakeSchedulerApi, patientId: string, walkIn: boolean) =>
    firstValueFrom(
      fake.bookAppointment({
        centerId: 'maadi',
        doctorId: 'sara',
        date: DATE,
        start: '11:00',
        typeId: 'new-visit',
        slots: 1,
        patientId,
        walkIn,
      }),
    );

  describe('what it shows', () => {
    it('a booked appointment of today, read with GET appointments/{id}', async () => {
      await open();
      await show('a1');
      expect(read).toHaveBeenCalledOnceWith('a1');
      expect(text('details-patient')).toBe('Omar Khaled');
      expect(all('details-patient-status').length).toBe(0);
      expect(text('details-mobile')).toBe('ends 101 en');
      expect(text('details-status')).toBe('booked en');
      expect(text('details-date')).toBe('Sunday, 1 March 2026');
      expect(text('details-time')).toBe('10:00–10:30');
      expect(text('details-doctor')).toBe('Sara Nabil');
      expect(text('details-specialty')).toBe('Cardiology');
      expect(text('details-center')).toBe('Maadi');
      expect(text('details-type')).toBe('New visit');
      expect(all('details-walk-in').length).toBe(0);
      expect(all('details-rebooking').length).toBe(0);
      expect(all('details-cancel-reason').length).toBe(0);
      expect(actions()).toEqual([
        'details-move',
        'details-cancel',
        'details-arrive',
        'details-close',
      ]);
    });

    it('never the full mobile, and no visit reason', async () => {
      await open();
      await show('a1');
      const shown = dialog()!.textContent!;
      expect(shown).not.toContain('01900000101');
      expect(shown.replace('2026', '')).not.toMatch(/\d{4,}/);
      expect(dialog()!.querySelectorAll('dt').length).toBe(6);
    });

    it('an arrived appointment: nothing to mark, and no undo', async () => {
      await open();
      await show('a5');
      expect(text('details-status')).toBe('arrived en');
      expect(one('details-status').dataset['status']).toBe('ARRIVED');
      expect(text('details-type')).toBe('Follow-up');
      expect(actions()).toEqual(['details-close']);
    });

    it('a walk-in', async () => {
      let id = '';
      await open({ before: async (fake) => ({ id } = await walkIn(fake, 'p15', true)) });
      await show(id);
      expect(text('details-patient')).toBe('Hana Adel');
      expect(text('details-walk-in')).toBe('walk-in en');
      expect(text('details-status')).toBe('arrived en');
      expect(actions()).toEqual(['details-close']);
    });

    it('tomorrow, needs rebooking: marked, to cancel but not to be marked as arrived', async () => {
      await open();
      await click(one('next'));
      await show('a13');
      expect(text('details-date')).toBe('Monday, 2 March 2026');
      expect(text('details-rebooking')).toBe('rebook en');
      expect(text('details-status')).toBe('booked en');
      expect(actions()).toEqual(['details-move', 'details-cancel', 'details-close']);
    });

    it('a later day: a provisional patient can be registered, an inactive one not', async () => {
      await open();
      await click(one('next'));
      await click(one('next'));
      await show('a2');
      expect(text('details-patient-status')).toBe('provisional en');
      expect(actions()).toEqual([
        'details-complete',
        'details-move',
        'details-cancel',
        'details-close',
      ]);
      await click(one('details-close'));
      await show('a3');
      expect(text('details-patient-status')).toBe('inactive en');
      expect(actions()).toEqual(['details-move', 'details-cancel', 'details-close']);
    });

    it('yesterday: an appointment that stayed booked cannot be marked as arrived', async () => {
      await open();
      const a1 = await firstValueFrom(api.appointment('a1'));
      read.and.returnValue(of({ ...a1, date: '2026-02-28' }));
      await show('a1');
      expect(text('details-date')).toBe('Saturday, 28 February 2026');
      expect(text('details-status')).toBe('booked en');
      expect(actions()).toEqual(['details-close']);
    });

    it('a cancelled appointment, with the reason of the cancellation', async () => {
      await open();
      const a1 = await firstValueFrom(api.appointment('a1'));
      read.and.returnValue(of({ ...a1, status: 'CANCELLED', cancelReason: 'BOOKED_BY_MISTAKE' }));
      await show('a1');
      expect(text('details-status')).toBe('cancelled en');
      expect(text('details-cancel-reason')).toBe('by mistake en');
      expect(actions()).toEqual(['details-close']);
    });
  });

  describe('mark as arrived', () => {
    it('asks first, with the patient and the time', async () => {
      await open();
      await show('a1');
      await click(one('details-arrive'));
      expect(text('confirm-message')).toBe('Omar Khaled at 10:00–10:30 en');
      expect(text('confirm-ok')).toBe('arrive en');
      await click(one('confirm-cancel'));
      expect(checkIn).not.toHaveBeenCalled();
      expect(dialog()).not.toBeNull();
      expect(text('details-status')).toBe('booked en');
    });

    it('sends the version that was read, then reads the visible range again', async () => {
      await open();
      await show('a1');
      schedule.calls.reset();
      await arrive();
      // The HTTP API sends the version as If-Match.
      expect(checkIn).toHaveBeenCalledOnceWith('a1', 1);
      expect(schedule).toHaveBeenCalledOnceWith('maadi', DATE, DATE);
      expect(toasts()).toEqual(['success: scheduler.schedule.details.arrive.done']);
      expect(text('details-status')).toBe('arrived en');
      expect(actions()).toEqual(['details-close']);
      expect(text('status', card('a1'))).toBe('arrived en');
    });

    it('a provisional patient: as for a registered one, and the registration stays open', async () => {
      let id = '';
      await open({
        before: async (fake) => ({ id } = await walkIn(fake, FAKE_PROVISIONAL_PATIENT, false)),
      });
      await show(id);
      expect(text('details-patient')).toBe('Selim Ramy');
      expect(text('details-patient-status')).toBe('provisional en');
      expect(actions()).toEqual([
        'details-complete',
        'details-move',
        'details-cancel',
        'details-arrive',
        'details-close',
      ]);

      await arrive();
      expect(checkIn).toHaveBeenCalledOnceWith(id, 1);
      expect(text('details-status')).toBe('arrived en');
      expect(text('details-patient-status')).toBe('provisional en');
      expect(actions()).toEqual(['details-complete', 'details-close']);

      // The app's patient page, by ID only: on the fake API there is no such patient to open.
      expect(one('details-complete').dataset['patientId']).toBe(FAKE_PROVISIONAL_PATIENT);
      await click(one('details-complete'));
      expect(register).toHaveBeenCalledOnceWith(FAKE_PROVISIONAL_PATIENT);
      expect(dialog()).toBeNull();
    });

    for (const [failure, message] of [
      ['status-changed', 'errors.appointment.status-changed'],
      ['stale', 'errors.common.precondition-failed'],
      ['patient-inactive', 'errors.appointment.patient-inactive'],
    ] as [FakeFailure, string][]) {
      it(`${failure}: a message, then the current details`, async () => {
        await open();
        await show('a1');
        read.calls.reset();
        schedule.calls.reset();
        api.failNext(failure);
        await arrive();
        expect(toasts()).toEqual([`error: ${message}`]);
        expect(read).toHaveBeenCalledOnceWith('a1');
        expect(schedule).toHaveBeenCalledTimes(1);
        expect(dialog()).not.toBeNull();
        expect(text('details-status')).toBe('booked en');
      });
    }

    it('cancelled by someone else meanwhile: status-changed, then it shows as cancelled', async () => {
      await open();
      await show('a1');
      await firstValueFrom(api.cancelAppointment('a1', 1, 'BOOKED_BY_MISTAKE'));
      await arrive();
      expect(toasts()).toEqual(['error: errors.appointment.status-changed']);
      expect(text('details-status')).toBe('cancelled en');
      expect(text('details-cancel-reason')).toBe('by mistake en');
      expect(actions()).toEqual(['details-close']);
      // The schedule never holds a cancelled appointment.
      expect(document.querySelector('[data-appointment-id="a1"]')).toBeNull();
    });

    for (const failure of ['server', 'network'] as FakeFailure[]) {
      it(`${failure} error: a message, and it can be tried again`, async () => {
        await open();
        await show('a1');
        read.calls.reset();
        api.failNext(failure);
        await arrive();
        expect(toasts()).toEqual(['error: scheduler.schedule.details.arrive.failed']);
        expect(read).not.toHaveBeenCalled();
        expect(actions()).toEqual([
          'details-move',
          'details-cancel',
          'details-arrive',
          'details-close',
        ]);
        await arrive();
        expect(text('details-status')).toBe('arrived en');
      });
    }

    it('the appointment is gone: closes and reads the schedule again', async () => {
      await open();
      await show('a1');
      schedule.calls.reset();
      checkIn.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
      await arrive();
      expect(dialog()).toBeNull();
      expect(toasts()).toEqual(['error: scheduler.schedule.details.gone']);
      expect(schedule).toHaveBeenCalledOnceWith('maadi', DATE, DATE);
    });
  });

  describe('cancel an appointment', () => {
    const confirmDialog = () =>
      document.querySelector<HTMLElement>('clg-cancel-appointment-dialog');
    const reasons = () => all('cancel-reason') as HTMLInputElement[];
    const slots = (doctorId: string) =>
      all(
        'book-slot',
        document.querySelector(`[data-testid="day-column"][data-id="${doctorId}"]`)!,
      );
    const starts = (doctorId: string) => slots(doctorId).map((item) => item.dataset['slotStart']);

    /** Presses "Cancel appointment" in the details, chooses the reason, and confirms. */
    async function cancelWith(reason?: CancelReason) {
      await click(one('details-cancel'));
      await confirmWith(reason);
    }

    async function confirmWith(reason?: CancelReason) {
      if (reason) {
        await click(reasons().find((item) => item.value === reason)!);
      }
      await click(one('cancel-confirm'));
    }

    it('asks first: patient, doctor, date, time and the reasons, none chosen', async () => {
      await open();
      await show('a1');
      await click(one('details-cancel'));
      expect(text('cancel-patient')).toBe('Omar Khaled');
      expect(text('cancel-doctor')).toBe('Sara Nabil');
      expect(text('cancel-date')).toBe('Sunday, 1 March 2026');
      expect(text('cancel-time')).toBe('10:00–10:30');
      expect(reasons().map((item) => item.value)).toEqual([...CANCEL_REASONS]);
      expect(reasons().some((item) => item.checked)).toBeFalse();
      expect(reasons().map((item) => clean(item.closest('label')!.textContent))).toEqual([
        'patient request en',
        'doctor unavailable en',
        'by mistake en',
        'other en',
      ]);
      // No free text.
      expect(confirmDialog()!.querySelectorAll('textarea, input:not([type="radio"])').length).toBe(
        0,
      );
      // Two buttons that cannot be mistaken for each other: no bare "Cancel".
      expect(text('cancel-confirm')).toBe('cancel appointment en');
      expect(text('cancel-keep')).toBe('keep appointment en');
      expect(confirmDialog()!.textContent).not.toContain('cancel en');

      await click(one('cancel-keep'));
      expect(confirmDialog()).toBeNull();
      expect(cancel).not.toHaveBeenCalled();
      expect(dialog()).not.toBeNull();
      expect(text('details-status')).toBe('booked en');
    });

    it('no reason: says so, and nothing is sent', async () => {
      await open();
      await show('a1');
      await cancelWith();
      expect(cancel).not.toHaveBeenCalled();
      expect(text('cancel-reason-error')).toBe('choose a reason en');
      expect(one('cancel-reason-error').getAttribute('role')).toBe('alert');
      expect(one('cancel-reasons').getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(reasons()[0]);
      expect(confirmDialog()).not.toBeNull();

      await click(reasons()[3]);
      expect(all('cancel-reason-error').length).toBe(0);
      await click(one('cancel-confirm'));
      expect(cancel).toHaveBeenCalledOnceWith('a1', 1, 'OTHER');
    });

    for (const reason of CANCEL_REASONS) {
      it(`${reason}: sends it with the version, closes both dialogs and reads again`, async () => {
        await open();
        await show('a1');
        schedule.calls.reset();
        rebooking.calls.reset();
        await cancelWith(reason);
        // The HTTP API sends the version as If-Match.
        expect(cancel).toHaveBeenCalledOnceWith('a1', 1, reason);
        expect(confirmDialog()).toBeNull();
        expect(dialog()).toBeNull();
        expect(toasts()).toEqual(['success: scheduler.schedule.details.cancel.done']);
        expect(schedule).toHaveBeenCalledOnceWith('maadi', DATE, DATE);
        expect(rebooking).toHaveBeenCalledOnceWith('maadi');
        // Kept by the server with its reason, and not on the schedule.
        expect(document.querySelector('[data-appointment-id="a1"]')).toBeNull();
        const kept = await firstValueFrom(api.appointment('a1'));
        expect(kept.status).toBe('CANCELLED');
        expect(kept.cancelReason).toBe(reason);
        // The freed slot has the focus.
        expect(starts('sara')).toContain('10:00');
        expect(document.activeElement).toBe(
          slots('sara').find((item) => item.dataset['slotStart'] === '10:00')!,
        );
      });
    }

    it('an arrived appointment and a past one cannot be cancelled', async () => {
      await open();
      await show('a5');
      expect(text('details-status')).toBe('arrived en');
      expect(all('details-cancel').length).toBe(0);
      await click(one('details-close'));

      const a1 = await firstValueFrom(api.appointment('a1'));
      read.and.returnValue(of({ ...a1, date: '2026-02-28' }));
      await show('a1');
      expect(text('details-status')).toBe('booked en');
      expect(all('details-cancel').length).toBe(0);
    });

    it('a 2-slot appointment frees both slots', async () => {
      let id = '';
      await open({
        before: async (fake) =>
          ({ id } = await firstValueFrom(
            fake.bookAppointment({
              centerId: 'maadi',
              doctorId: 'sara',
              date: DATE,
              start: '11:00',
              typeId: 'procedure',
              slots: 2,
              patientId: 'p15',
              walkIn: false,
            }),
          )),
      });
      expect(starts('sara')).not.toContain('11:00');
      expect(starts('sara')).not.toContain('11:30');
      await show(id);
      expect(text('details-time')).toBe('11:00–12:00');
      await cancelWith('PATIENT_REQUEST');
      expect(starts('sara')).toContain('11:00');
      expect(starts('sara')).toContain('11:30');
      // The first of them has the focus.
      expect((document.activeElement as HTMLElement).dataset['slotStart']).toBe('11:00');
    });

    it('needs rebooking: the counter follows the cancellation', async () => {
      await open();
      await click(one('next'));
      const { count } = await firstValueFrom(api.rebooking('maadi'));
      expect(count).toBeGreaterThan(0);
      expect(text('rebooking-list')).toBe(`${count} to rebook en`);
      await show('a13');
      expect(text('details-rebooking')).toBe('rebook en');
      rebooking.calls.reset();
      await cancelWith('DOCTOR_UNAVAILABLE');
      expect(rebooking).toHaveBeenCalledOnceWith('maadi');
      expect(text(count > 1 ? 'rebooking-list' : 'rebooking-count')).toBe(
        `${count - 1} to rebook en`,
      );
      // Hany is absent: there is no slot to book, so the schedule has the focus.
      expect(document.activeElement).toBe(one('schedule-grid'));
    });

    for (const [failure, message] of [
      ['status-changed', 'errors.appointment.status-changed'],
      ['stale', 'errors.common.precondition-failed'],
    ] as [FakeFailure, string][]) {
      it(`${failure}: a message, then the current details`, async () => {
        await open();
        await show('a1');
        read.calls.reset();
        schedule.calls.reset();
        api.failNext(failure);
        await cancelWith('OTHER');
        expect(toasts()).toEqual([`error: ${message}`]);
        expect(confirmDialog()).toBeNull();
        expect(dialog()).not.toBeNull();
        expect(read).toHaveBeenCalledOnceWith('a1');
        expect(schedule).toHaveBeenCalledTimes(1);
        expect(text('details-status')).toBe('booked en');
      });
    }

    it('arrived meanwhile: status-changed, then it shows as arrived', async () => {
      await open();
      await show('a1');
      await firstValueFrom(api.checkIn('a1', 1));
      await cancelWith('BOOKED_BY_MISTAKE');
      expect(toasts()).toEqual(['error: errors.appointment.status-changed']);
      expect(text('details-status')).toBe('arrived en');
      expect(actions()).toEqual(['details-close']);
      expect(text('status', card('a1'))).toBe('arrived en');
    });

    for (const failure of ['server', 'network', 'forbidden'] as FakeFailure[]) {
      it(`${failure} error: a message, the reason stays and it can be tried again`, async () => {
        await open();
        await show('a1');
        read.calls.reset();
        api.failNext(failure);
        await cancelWith('PATIENT_REQUEST');
        expect(text('cancel-failed')).toBe('cancel failed en');
        expect(read).not.toHaveBeenCalled();
        expect(dialog()).not.toBeNull();
        expect(reasons().find((item) => item.checked)?.value).toBe('PATIENT_REQUEST');
        await click(one('cancel-confirm'));
        expect(cancel.calls.allArgs()).toEqual([
          ['a1', 1, 'PATIENT_REQUEST'],
          ['a1', 1, 'PATIENT_REQUEST'],
        ]);
        expect(confirmDialog()).toBeNull();
        expect(dialog()).toBeNull();
      });
    }

    it('the appointment is gone: closes both and reads the schedule again', async () => {
      await open();
      await show('a1');
      schedule.calls.reset();
      cancel.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
      await cancelWith('OTHER');
      expect(confirmDialog()).toBeNull();
      expect(dialog()).toBeNull();
      expect(toasts()).toEqual(['error: scheduler.schedule.details.gone']);
      expect(schedule).toHaveBeenCalledOnceWith('maadi', DATE, DATE);
    });

    for (const roles of [['DOCTOR'], ['ORG_ADMIN', 'DOCTOR']]) {
      it(`${roles.join(' and ')}: reads only, no cancel`, async () => {
        await open({ roles });
        await show('a1');
        expect(all('details-cancel').length).toBe(0);
      });
    }

    it('keyboard: native radios in one group, Enter sends, Escape keeps the appointment', async () => {
      await open();
      await show('a1');
      const opener = one('details-cancel');
      expect(opener.getAttribute('aria-haspopup')).toBe('dialog');
      opener.focus();
      await click(opener);
      const container = confirmDialog()!.closest<HTMLElement>('[role="dialog"]')!;
      expect(container.contains(document.activeElement)).toBeTrue();
      expect(
        clean(document.getElementById(container.getAttribute('aria-labelledby')!)!.textContent),
      ).toBe('cancel? en');
      const group = one('cancel-reasons');
      expect(group.getAttribute('role')).toBe('radiogroup');
      expect(group.getAttribute('aria-required')).toBe('true');
      expect(
        clean(document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent),
      ).toBe('why en');
      // One name: the arrow keys move between them, and Tab reaches the group once.
      expect(new Set(reasons().map((item) => item.name)).size).toBe(1);
      expect(reasons().every((item) => item.type === 'radio' && item.closest('label'))).toBeTrue();
      // Enter in the form presses its submit button, which is outside it.
      const submit = one('cancel-confirm') as HTMLButtonElement;
      expect(submit.type).toBe('submit');
      expect(submit.form).toBe(one('cancel-form') as HTMLFormElement);
      expect((one('cancel-keep') as HTMLButtonElement).type).toBe('button');

      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
      );
      await settle();
      expect(confirmDialog()).toBeNull();
      expect(dialog()).not.toBeNull();
      expect(cancel).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(one('details-cancel'));

      await click(one('details-cancel'));
      await click(reasons()[0]);
      (one('cancel-form') as HTMLFormElement).requestSubmit();
      await settle();
      expect(cancel).toHaveBeenCalledOnceWith('a1', 1, 'PATIENT_REQUEST');
      expect(dialog()).toBeNull();
    });

    it('Week: after a cancel the schedule has the focus', async () => {
      await open({ view: 'week' });
      await show('a1');
      await cancelWith('OTHER');
      expect(dialog()).toBeNull();
      expect(document.querySelector('[data-appointment-id="a1"]')).toBeNull();
      expect(document.activeElement).toBe(one('schedule-grid'));
    });

    it('Arabic: right to left, with the Arabic names', async () => {
      await open({ lang: 'ar' });
      await show('a1');
      await click(one('details-cancel'));
      expect(confirmDialog()!.closest('[dir]')!.getAttribute('dir')).toBe('rtl');
      expect(text('cancel-patient')).toBe('عمر خالد');
      expect(text('cancel-doctor')).toBe('سارة نبيل');
      expect(text('cancel-date')).toMatch(/مارس/);
      expect(one('cancel-time').textContent).toContain('\u{2066}10:00');
      expect(text('cancel-confirm')).toBe('cancel appointment ar');
      expect(text('cancel-keep')).toBe('keep appointment ar');
      await confirmWith('OTHER');
      expect(cancel).toHaveBeenCalledOnceWith('a1', 1, 'OTHER');
      expect(dialog()).toBeNull();
    });

    it('English: left to right', async () => {
      await open({ lang: 'en' });
      await show('a1');
      await click(one('details-cancel'));
      expect(confirmDialog()!.closest('[dir]')!.getAttribute('dir')).toBe('ltr');
      expect(text('cancel-doctor')).toBe('Sara Nabil');
    });

    it('375 px: the question fits without scrolling sideways', async () => {
      await open();
      await show('a1');
      await click(one('details-cancel'));
      const pane = confirmDialog()!.closest<HTMLElement>('.cdk-overlay-pane')!;
      const wrapper = pane.closest<HTMLElement>('.cdk-global-overlay-wrapper')!;
      wrapper.style.width = '375px';
      const edge = pane.getBoundingClientRect();
      expect(edge.width).toBeLessThanOrEqual(375);
      expect(pane.scrollWidth).toBeLessThanOrEqual(pane.clientWidth);
      for (const item of pane.querySelectorAll<HTMLElement>('button, label, dt, dd, p')) {
        const box = item.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(Math.floor(edge.left));
        expect(box.right).toBeLessThanOrEqual(Math.ceil(edge.right));
      }
      wrapper.style.width = '';
    });
  });

  describe('reading the details', () => {
    it('fails: a message and a retry', async () => {
      await open();
      api.failNext('server');
      await show('a1');
      expect(all('details-error').length).toBe(1);
      expect(actions()).toEqual(['details-close']);
      await click(one('details-retry'));
      expect(all('details-error').length).toBe(0);
      expect(text('details-patient')).toBe('Omar Khaled');
    });

    it('the appointment is gone: closes and reads the schedule again', async () => {
      await open();
      schedule.calls.reset();
      read.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
      await show('a1');
      expect(dialog()).toBeNull();
      expect(toasts()).toEqual(['error: scheduler.schedule.details.gone']);
      expect(schedule).toHaveBeenCalledOnceWith('maadi', DATE, DATE);
    });
  });

  describe('by role', () => {
    it('a doctor reads their own appointments only', async () => {
      await open({ roles: ['DOCTOR'] });
      // Sara is the doctor; nobody else has a card with a name.
      expect(
        [...document.querySelectorAll('[data-appointment-id]')].map((item) =>
          item.getAttribute('data-appointment-id'),
        ),
      ).toEqual(['a1']);
      await show('a1');
      expect(text('details-patient')).toBe('Omar Khaled');
      expect(actions()).toEqual(['details-close']);
    });

    it('a doctor does not complete a registration', async () => {
      await open({
        roles: ['DOCTOR'],
        before: (fake) => walkIn(fake, FAKE_PROVISIONAL_PATIENT, false),
      });
      await click(document.querySelectorAll<HTMLElement>('button[data-appointment-id]')[1]);
      expect(text('details-patient-status')).toBe('provisional en');
      expect(actions()).toEqual(['details-close']);
    });

    it('an org admin cannot open details and gets no names', async () => {
      await open({ roles: ['ORG_ADMIN'] });
      expect(all('busy').length).toBeGreaterThan(0);
      expect(all('open-appointment').length).toBe(0);
      expect(all('card').length).toBe(0);
      expect(document.body.textContent).not.toContain('Omar Khaled');
      expect(read).not.toHaveBeenCalled();
    });

    it('an org admin who is a doctor reads their own', async () => {
      await open({ roles: ['ORG_ADMIN', 'DOCTOR'] });
      expect(all('open-appointment').length).toBe(1);
      await show('a1');
      expect(actions()).toEqual(['details-close']);
    });

    it('a receptionist who is a doctor marks as arrived', async () => {
      await open({ roles: ['DOCTOR', 'RECEPTIONIST'] });
      await show('a1');
      expect(actions()).toEqual([
        'details-move',
        'details-cancel',
        'details-arrive',
        'details-close',
      ]);
    });

    describe('the role service', () => {
      const STATUSES: AppointmentDetailsStatus[] = ['BOOKED', 'ARRIVED', 'CANCELLED'];
      const PATIENTS: PatientStatus[] = ['REGISTERED', 'PROVISIONAL', 'INACTIVE'];
      const DATES = ['2026-02-28', DATE, '2026-03-02'];

      function access(roles: string[]) {
        TestBed.configureTestingModule({
          providers: [
            provideZonelessChangeDetection(),
            ScheduleAccess,
            { provide: SCHEDULER_USER_ROLES, useValue: () => roles },
            { provide: TODAY, useValue: () => DATE },
          ],
        });
        return TestBed.inject(ScheduleAccess);
      }

      const cases = STATUSES.flatMap((status) =>
        PATIENTS.flatMap((patientStatus) =>
          DATES.map((date) => ({ status, patientStatus, date }) as AppointmentDetails),
        ),
      );

      it('a receptionist marks only a booked appointment of today, of an active patient', () => {
        const desk = access(['RECEPTIONIST']);
        expect(desk.opensAppointments()).toBeTrue();
        for (const item of cases) {
          expect(desk.marksArrived(item))
            .withContext(JSON.stringify(item))
            .toBe(
              item.status === 'BOOKED' && item.date === DATE && item.patientStatus !== 'INACTIVE',
            );
          expect(desk.completesRegistration(item))
            .withContext(JSON.stringify(item))
            .toBe(item.patientStatus === 'PROVISIONAL' && item.status !== 'CANCELLED');
          // Today or later, whoever the patient is; never an arrived or a past one.
          expect(desk.cancels(item))
            .withContext(JSON.stringify(item))
            .toBe(item.status === 'BOOKED' && item.date >= DATE);
        }
      });

      for (const roles of [['DOCTOR'], ['ORG_ADMIN'], ['ORG_ADMIN', 'DOCTOR'], []]) {
        it(`${roles.join(' and ') || 'no role'}: no action at all`, () => {
          const other = access(roles);
          expect(other.opensAppointments()).toBe(roles.includes('DOCTOR'));
          for (const item of cases) {
            expect(other.marksArrived(item)).toBeFalse();
            expect(other.cancels(item)).toBeFalse();
            expect(other.completesRegistration(item)).toBeFalse();
          }
        });
      }
    });
  });

  describe('the dialog and the page', () => {
    it('keyboard: a card is a button, Escape closes and gives the focus back to it', async () => {
      await open();
      const button = card('a1');
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect(button.getAttribute('aria-haspopup')).toBe('dialog');
      expect(text('card-label', button)).toBe('Omar Khaled, 10:00–10:30, Sara Nabil, booked en');
      button.focus();
      await click(button);
      const container = dialog()!.closest<HTMLElement>('[role="dialog"]')!;
      expect(container.contains(document.activeElement)).toBeTrue();
      expect(
        clean(document.getElementById(container.getAttribute('aria-labelledby')!)!.textContent),
      ).toBe('details en');

      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
      );
      await settle();
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(card('a1'));
    });

    it('closing after an arrival gives the focus back to the card', async () => {
      await open();
      await show('a1');
      await arrive();
      await click(one('details-close'));
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(card('a1'));
    });

    it('an automatic refresh keeps the dialog open', async () => {
      await open();
      await show('a1');
      schedule.calls.reset();
      // Coming back to the tab refreshes at once.
      document.dispatchEvent(new Event('visibilitychange'));
      await settle();
      expect(schedule).toHaveBeenCalledOnceWith('maadi', DATE, DATE, { refresh: true });
      expect(dialog()).not.toBeNull();
      expect(text('details-patient')).toBe('Omar Khaled');
      await click(one('details-close'));
      expect(document.activeElement).toBe(card('a1'));
    });

    it('Week: an appointment opens its details, the day and "+N more" open the day', async () => {
      await open({ view: 'week' });
      const today = document.querySelector<HTMLElement>(`[data-date="${DATE}"]`)!;
      // Laila is fully booked: two are written, the others counted.
      const laila = today.querySelector<HTMLElement>('[data-testid="week-cell"][data-id="laila"]')!;
      const written = all('cell-appointment', laila);
      expect(written.map((item) => item.tagName)).toEqual(['BUTTON', 'BUTTON']);
      expect(one('cell-more', laila).textContent!.trim()).toBe('+4 more en');
      // Neither button is inside the other, and the count belongs to the day's button.
      expect(laila.querySelectorAll('button button').length).toBe(0);
      expect(one('cell-more', laila).closest('button')).toBeNull();

      await show('a1');
      expect(read).toHaveBeenCalledOnceWith('a1');
      expect(text('details-patient')).toBe('Omar Khaled');
      expect(all('week-view').length).toBe(1);
      await click(one('details-close'));
      expect(document.activeElement).toBe(card('a1'));

      await click(one('week-cell-day', laila));
      expect(all('day-view').length).toBe(1);
      expect(dialog()).toBeNull();
    });

    it('Arabic: right to left, with the Arabic names', async () => {
      await open({ lang: 'ar' });
      await show('a1');
      expect(dialog()!.closest('[dir]')!.getAttribute('dir')).toBe('rtl');
      expect(text('details-patient')).toBe('عمر خالد');
      expect(text('details-doctor')).toBe('سارة نبيل');
      expect(text('details-specialty')).toBe('أمراض القلب');
      expect(text('details-center')).toBe('المعادي');
      expect(text('details-type')).toBe('كشف جديد');
      expect(text('details-date')).toMatch(/مارس/);
      expect(text('details-status')).toBe('booked ar');
      // The time keeps its direction inside the Arabic text.
      expect(one('details-time').textContent).toContain('\u{2066}10:00');
      await click(one('details-arrive'));
      expect(text('confirm-message')).toBe('عمر خالد at 10:00–10:30 ar');
    });

    it('English: left to right', async () => {
      await open({ lang: 'en' });
      await show('a1');
      expect(dialog()!.closest('[dir]')!.getAttribute('dir')).toBe('ltr');
      expect(text('details-doctor')).toBe('Sara Nabil');
    });

    it('375 px: the dialog fits without scrolling sideways', async () => {
      let id = '';
      await open({
        before: async (fake) => ({ id } = await walkIn(fake, FAKE_PROVISIONAL_PATIENT, false)),
      });
      await show(id);
      const wrapper = document.querySelector<HTMLElement>('.cdk-global-overlay-wrapper')!;
      wrapper.style.width = '375px';
      const pane = wrapper.querySelector<HTMLElement>('.cdk-overlay-pane')!;
      const edge = pane.getBoundingClientRect();
      expect(edge.width).toBeLessThanOrEqual(375);
      expect(pane.scrollWidth).toBeLessThanOrEqual(pane.clientWidth);
      // All five actions are there: the longest row of buttons.
      expect(actions().length).toBe(5);
      for (const item of pane.querySelectorAll<HTMLElement>('button, dt, dd, p')) {
        const box = item.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(Math.floor(edge.left));
        expect(box.right).toBeLessThanOrEqual(Math.ceil(edge.right));
      }
      wrapper.style.width = '';
    });
  });
});
