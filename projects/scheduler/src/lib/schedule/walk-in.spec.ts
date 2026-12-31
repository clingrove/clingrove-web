import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { ToastService } from '@clingrove/ui';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { firstValueFrom, map, of, throwError } from 'rxjs';

import { FakePatientLookup, FakePatients, FakeSchedulerApi } from '../../../testing/src/public-api';
import { NOW_TIME, TODAY } from '../configuration/closed-dates';
import { SCHEDULER_CLOCK } from '../data/appointment-slots';
import { PatientLookup, SCHEDULER_COMPLETE_REGISTRATION } from '../data/patient-lookup';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { DoctorDay, DoctorDayState, Schedule } from '../data/scheduler.models';
import { SCHEDULER_ROUTES } from '../scheduler.routes';
import { preferencesKey } from './schedule-preferences';
import { walkInTime } from './walk-in';

/** A Sunday: sara works 10:00-14:00 and 18:00-21:00 in 30 minutes, booked at 10:00. */
const DATE = '2026-03-01';
const CENTERS: SchedulerCenter[] = [
  { id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' },
  { id: 'dokki', nameAr: 'الدقي', nameEn: 'Dokki' },
];
/** Cairo is two hours ahead of UTC in March. */
const at = (time: string, date = DATE) => new Date(`${date}T${time}:00+02:00`);

const texts = (lang: string) => ({
  common: { choose: `choose ${lang}`, actions: { cancel: `cancel ${lang}` } },
  errors: { appointment: { 'patient-overlap': `patient overlap ${lang}` } },
  scheduler: {
    schedule: {
      dayView: {
        card: '{{patient}}, {{time}}, {{doctor}}, {{status}}',
        status: { BOOKED: `booked ${lang}`, ARRIVED: `arrived ${lang}` },
      },
      find: { mobile: `ends {{digits}} ${lang}` },
      book: {
        slot: '{{doctor}}; {{date}}; {{time}}',
        title: `book ${lang}`,
        save: `book it ${lang}`,
        patient: { status: { PROVISIONAL: `provisional ${lang}` } },
        length: { minutes: '{{minutes}} min' },
      },
      walkIn: {
        action: `walk-in ${lang}`,
        title: `walk-in today ${lang}`,
        save: `save walk-in ${lang}`,
        allSpecialties: `all specialties ${lang}`,
        doctorRequired: `doctor required ${lang}`,
        option: '{{doctor}}: {{time}}',
        next: `next ${lang}`,
        reason: {
          FULL: `full ${lang}`,
          ABSENT: `absent ${lang}`,
          OFF: `off ${lang}`,
          CENTER_CLOSED: `closed ${lang}`,
          HOURS_NOT_SET: `no hours ${lang}`,
        },
        moved: `now {{time}}, confirm ${lang}`,
        gone: `gone ${lang}`,
        provisional: `{{patient}} is provisional ${lang}`,
        complete: `complete registration ${lang}`,
      },
    },
  },
});

describe('walkInTime', () => {
  const day = (changes: Partial<DoctorDay> = {}): DoctorDay => ({
    doctorId: 'sara',
    date: DATE,
    state: 'WORKING',
    periods: [
      { from: '10:00', to: '11:00' },
      { from: '18:00', to: '19:00' },
    ],
    slotMinutes: 30,
    bookedCount: 0,
    freeCount: 4,
    appointments: [],
    ...changes,
  });
  const booked = (start: string, end: string) => ({
    id: start,
    start,
    end,
    patientNameAr: '',
    patientNameEn: '',
    status: 'BOOKED' as const,
    needsRebooking: false,
  });

  it('is the next free slot, also one that has begun', () => {
    expect(walkInTime(day(), at('08:00'), 1)).toEqual({ start: '10:00' });
    expect(walkInTime(day(), at('10:10'), 1)).toEqual({ start: '10:00' });
    expect(walkInTime(day(), at('10:30'), 1)).toEqual({ start: '10:30' });
    expect(walkInTime(day({ appointments: [booked('10:00', '10:30')] }), at('08:00'), 1)).toEqual({
      start: '10:30',
    });
  });

  it('two slots are in a row, never across the break of a split shift', () => {
    expect(walkInTime(day(), at('08:00'), 2)).toEqual({ start: '10:00' });
    expect(walkInTime(day({ appointments: [booked('10:30', '11:00')] }), at('08:00'), 2)).toEqual({
      start: '18:00',
    });
    expect(walkInTime(day(), at('10:40'), 2)).toEqual({ start: '18:00' });
    // The names are left out for an Org Admin: the booked times still count.
    expect(
      walkInTime(
        day({ appointments: undefined, busyPeriods: [{ from: '10:00', to: '11:00' }] }),
        at('08:00'),
        1,
      ),
    ).toEqual({ start: '18:00' });
  });

  it('the end of the day and a full doctor have no time', () => {
    expect(walkInTime(day(), at('18:40'), 1)).toEqual({ start: '18:30' });
    expect(walkInTime(day(), at('18:40'), 2)).toEqual({ reason: 'FULL' });
    expect(walkInTime(day(), at('19:00'), 1)).toEqual({ reason: 'FULL' });
    const full = day({ appointments: [booked('10:00', '11:00'), booked('18:00', '19:00')] });
    expect(walkInTime(full, at('08:00'), 1)).toEqual({ reason: 'FULL' });
    expect(walkInTime(undefined, at('08:00'), 1)).toEqual({ reason: 'FULL' });
    // Only today: never a time of another day.
    expect(walkInTime(day(), at('08:00', '2026-02-28'), 1)).toEqual({ reason: 'FULL' });
  });

  for (const state of ['ABSENT', 'OFF', 'CENTER_CLOSED', 'HOURS_NOT_SET'] as const) {
    it(`${state} is the reason, whatever the periods say`, () => {
      expect(walkInTime(day({ state }), at('08:00'), 1)).toEqual({ reason: state });
    });
  }
});

describe('Walk-in', () => {
  const KEY = preferencesKey('walk-in-user');
  let harness: RouterTestingHarness;
  let api: FakeSchedulerApi;
  let book: jasmine.Spy<SchedulerApi['bookAppointment']>;
  let schedule: jasmine.Spy<SchedulerApi['schedule']>;
  let register: jasmine.Spy<(patientId: string) => void>;
  /** The time in Cairo; a test moves it on. */
  let now: string;
  /** The next reading of the schedule fails, once. */
  let failToday: boolean;

  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(KEY);
  });

  async function open({
    lang = 'en' as Language,
    roles = ['RECEPTIONIST'],
    time = '08:00',
    view = 'day',
    /** Changes the fake data before the page reads it. */
    before = undefined as ((api: FakeSchedulerApi) => Promise<void>) | undefined,
    /** Sara's state of the day, instead of the fake's. */
    grey = undefined as DoctorDayState | undefined,
  } = {}) {
    now = time;
    failToday = false;
    localStorage.setItem(KEY, JSON.stringify({ centerId: 'maadi', view }));
    const patients = new FakePatients();
    const viewer = () => ({ roles, centerIds: CENTERS.map(({ id }) => id) });
    api = new FakeSchedulerApi({ viewer, delayMs: 0, today: DATE, patients });
    const lookup = new FakePatientLookup({ viewer, delayMs: 0, patients });
    await before?.(api);
    book = spyOn(api, 'bookAppointment').and.callThrough();
    const read = api.schedule.bind(api);
    schedule = spyOn(api, 'schedule').and.callFake((...args) => {
      if (failToday) {
        failToday = false;
        return throwError(() => new HttpErrorResponse({ status: 500 }));
      }
      return read(...args).pipe(
        map((answer): Schedule =>
          grey
            ? {
                ...answer,
                days: answer.days.map((day) =>
                  day.doctorId === 'sara'
                    ? { ...day, state: grey, periods: [], appointments: [], freeCount: 0 }
                    : day,
                ),
              }
            : answer,
        ),
      );
    });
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
              { provide: PatientLookup, useValue: lookup },
              { provide: SCHEDULER_CENTERS, useValue: of(CENTERS) },
              { provide: SCHEDULER_USER_ID, useValue: () => 'walk-in-user' },
              { provide: SCHEDULER_USER_ROLES, useValue: () => roles },
              { provide: SCHEDULER_COMPLETE_REGISTRATION, useValue: register },
            ],
            children: SCHEDULER_ROUTES,
          },
        ]),
        { provide: TODAY, useValue: () => DATE },
        { provide: NOW_TIME, useValue: () => now },
        { provide: SCHEDULER_CLOCK, useValue: () => at(now) },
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
  const dialog = () => document.querySelector<HTMLElement>('clg-booking-dialog');
  const select = (id: string) => one(id).querySelector('select')!;
  const options = (id: string) => [...select(id).options].map((item) => clean(item.text));
  const lengths = () => [...one('book-length').querySelectorAll('input')];
  const toasts = () =>
    TestBed.inject(ToastService)
      .toasts()
      .map(({ kind, messageKey }) => [kind, messageKey]);
  /** The time that is offered, next to its label. */
  const nextTime = () =>
    text('walkin-time').startsWith('next ')
      ? clean(one('walkin-time').querySelector('bdi')?.textContent)
      : '';
  const saveDisabled = () => one('book-save').getAttribute('aria-disabled') === 'true';

  async function walkIn() {
    one('walk-in').click();
    await settle();
  }

  async function choose(id: string, value: string) {
    select(id).value = value;
    select(id).dispatchEvent(new Event('change'));
    await settle();
  }

  async function length(slots: number) {
    lengths()[slots - 1].click();
    await settle();
  }

  async function pick(name: string) {
    const input = one('book-query').querySelector('input')!;
    input.value = name;
    input.dispatchEvent(new Event('input'));
    await settle(350);
    one('book-result').click();
    await settle();
  }

  async function save() {
    one('book-save').click();
    await settle();
  }

  /** Hana, a registered patient, for a new visit with Sara. */
  async function hanaWithSara() {
    await walkIn();
    await pick('Hana');
    await choose('walkin-doctor', 'sara');
    await choose('book-type', 'new-visit');
  }

  /** The highlighted card: it has the focus. */
  function expectFocusedCard(label: string) {
    const marked = document.querySelectorAll<HTMLElement>('li[aria-current="true"]');
    expect(marked.length).toBe(1);
    expect(text('card-label', marked[0])).toBe(label);
    expect(document.activeElement).toBe(marked[0]);
  }

  const bookedBySomeoneElse = (start: string, slots = 1) =>
    firstValueFrom(
      api.bookAppointment({
        centerId: 'maadi',
        doctorId: 'sara',
        date: DATE,
        start,
        typeId: 'new-visit',
        slots,
        patientId: 'p16',
        walkIn: false,
      }),
    );

  describe('the button', () => {
    for (const view of ['day', 'week', 'month']) {
      it(`is in the toolbar for a receptionist in the ${view} view, on another date too`, async () => {
        await open({ view });
        expect(text('walk-in')).toBe('walk-in en');
        expect(one('walk-in').tagName).toBe('BUTTON');
        one('next').click();
        await settle();
        expect(text('walk-in')).toBe('walk-in en');
      });
    }

    for (const roles of [['DOCTOR'], ['ORG_ADMIN'], ['ORG_ADMIN', 'DOCTOR']]) {
      it(`is not there for ${roles.join(' + ')}`, async () => {
        await open({ roles });
        expect(all('walk-in').length).toBe(0);
      });
    }

    it('a doctor who is also a receptionist has it', async () => {
      await open({ roles: ['DOCTOR', 'RECEPTIONIST'] });
      expect(all('walk-in').length).toBe(1);
    });
  });

  describe('the time', () => {
    it("lists the center's doctors with today's next free time, or why there is none", async () => {
      await open();
      await walkIn();
      expect(text('walkin-today-loading')).toBe('');
      // Today is on the page: it is not read again.
      expect(schedule.calls.count()).toBe(1);
      expect(clean(dialog()!.querySelector('h2')?.textContent)).toBe('walk-in today en');
      expect(text('book-save')).toBe('save walk-in en');
      // No slot was chosen: there is none to show, and nothing to pick a time from.
      expect(all('book-slot-details').length).toBe(0);
      expect(options('walkin-specialty')).toEqual([
        'all specialties en',
        'Cardiology',
        'Pediatrics',
      ]);
      const doctors = options('walkin-doctor');
      expect(doctors[0]).toBe('choose en');
      expect(doctors).toContain('Sara Nabil: 10:30');
      expect(doctors).toContain('Laila Hassan: full en');
      expect(doctors).toContain('Hany Samir: 10:00');
      expect(doctors).toContain('Mona Refaat: no hours en');
      // Tamer has left the center.
      expect(doctors.some((label) => label.includes('Tamer'))).toBe(false);
      expect(text('walkin-time')).toBe('');

      await choose('walkin-specialty', 'cardiology');
      expect(options('walkin-doctor')).toEqual([
        'choose en',
        'Sara Nabil: 10:30',
        'Hany Samir: 10:00',
      ]);
      await choose('walkin-doctor', 'sara');
      expect(nextTime()).toBe('10:30');
      expect(one('walkin-time').getAttribute('role')).toBe('status');
      expect(text('book-end')).toContain('11:00');
      expect(saveDisabled()).toBe(false);
      // The doctor of another specialty goes with the specialty.
      await choose('walkin-specialty', 'pediatrics');
      expect(select('walkin-doctor').value).toBe('');
      expect(text('walkin-time')).toBe('');
    });

    it('a slot that has begun is still the next one', async () => {
      await open({ time: '11:10' });
      await walkIn();
      await choose('walkin-doctor', 'sara');
      expect(nextTime()).toBe('11:00');
    });

    it('two slots: the type and the length move the time to where they fit', async () => {
      await open({ before: async () => void (await bookedBySomeoneElse('11:00')) });
      await walkIn();
      await choose('walkin-doctor', 'sara');
      expect(nextTime()).toBe('10:30');
      // Every length can be asked for: the time follows it.
      expect(lengths().map((item) => item.disabled)).toEqual([false, false, false, false]);
      await choose('book-type', 'procedure');
      expect(lengths().map((item) => item.checked)).toEqual([false, true, false, false]);
      expect(nextTime()).toBe('11:30');
      expect(options('walkin-doctor')).toContain('Sara Nabil: 11:30');
      expect(text('book-end')).toContain('12:30');
      await length(1);
      expect(nextTime()).toBe('10:30');
      await length(4);
      expect(nextTime()).toBe('11:30');
    });

    it('split shift: never across the break', async () => {
      await open({ time: '13:40' });
      await walkIn();
      await choose('walkin-doctor', 'sara');
      expect(nextTime()).toBe('13:30');
      await length(2);
      expect(nextTime()).toBe('18:00');
      expect(text('book-end')).toContain('19:00');
    });

    it('end of day: the last slot, then nothing', async () => {
      await open({ time: '20:40' });
      await walkIn();
      await choose('walkin-doctor', 'sara');
      expect(nextTime()).toBe('20:30');
      expect(saveDisabled()).toBe(false);
      await length(2);
      expect(text('walkin-reason')).toBe('full en');
      expect(all('book-end').length).toBe(0);
      expect(saveDisabled()).toBe(true);
      await length(1);
      expect(saveDisabled()).toBe(false);
      // The day is over.
      now = '21:00';
      await length(2);
      await length(1);
      expect(text('walkin-reason')).toBe('full en');
      expect(saveDisabled()).toBe(true);
    });

    for (const [doctor, reason] of [
      ['laila', 'full en'],
      ['mona', 'no hours en'],
    ]) {
      it(`${doctor}: "${reason}" in words, and nothing can be saved`, async () => {
        await open();
        await walkIn();
        await pick('Hana');
        await choose('book-type', 'new-visit');
        await choose('walkin-doctor', doctor);
        expect(text('walkin-reason')).toBe(reason);
        expect(text('walkin-time')).toBe(reason);
        expect(saveDisabled()).toBe(true);
        await save();
        expect(book).not.toHaveBeenCalled();
        expect(dialog()).not.toBeNull();
      });
    }

    for (const [state, reason] of [
      ['OFF', 'off en'],
      ['CENTER_CLOSED', 'closed en'],
      ['ABSENT', 'absent en'],
      ['HOURS_NOT_SET', 'no hours en'],
    ] as const) {
      it(`${state}: "${reason}" in words, and nothing can be saved`, async () => {
        await open({ grey: state });
        await walkIn();
        expect(options('walkin-doctor')).toContain(`Sara Nabil: ${reason}`);
        await pick('Hana');
        await choose('book-type', 'new-visit');
        await choose('walkin-doctor', 'sara');
        expect(text('walkin-reason')).toBe(reason);
        expect(saveDisabled()).toBe(true);
        await save();
        expect(book).not.toHaveBeenCalled();
      });
    }
  });

  describe('saving', () => {
    it('a registered patient arrives: today in the Day view, at the new card', async () => {
      await open();
      await hanaWithSara();
      await save();
      expect(book).toHaveBeenCalledOnceWith({
        centerId: 'maadi',
        doctorId: 'sara',
        date: DATE,
        start: '10:30',
        typeId: 'new-visit',
        slots: 1,
        patientId: 'p15',
        walkIn: true,
      });
      expect(dialog()).toBeNull();
      expect(toasts()).toEqual([['success', 'scheduler.schedule.walkIn.saved']]);
      expectFocusedCard('Hana Adel, 10:30–11:00, Sara Nabil, arrived en');
      // Registered: nothing is left to complete.
      expect(all('walkin-provisional').length).toBe(0);
    });

    it('a provisional patient arrives too, and the registration can be completed', async () => {
      await open();
      await walkIn();
      await pick('Selim');
      expect(text('book-chosen-status')).toBe('provisional en');
      await choose('walkin-doctor', 'sara');
      await choose('book-type', 'new-visit');
      await save();
      expect(book.calls.mostRecent().args[0]).toEqual(
        jasmine.objectContaining({ patientId: 'p16', walkIn: true, start: '10:30' }),
      );
      expectFocusedCard('Selim Ramy, 10:30–11:00, Sara Nabil, arrived en');
      expect(toasts()).toEqual([['success', 'scheduler.schedule.walkIn.saved']]);
      expect(text('walkin-provisional')).toContain('Selim Ramy is provisional en');
      expect(one('walkin-provisional').getAttribute('role')).toBe('status');
      expect(text('walkin-complete')).toBe('complete registration en');
      one('walkin-complete').click();
      await settle();
      // By ID only: no name or mobile leaves the page.
      expect(register).toHaveBeenCalledOnceWith('p16');
      expect(all('walkin-provisional').length).toBe(0);
    });

    it('a new provisional patient is added, then arrives', async () => {
      await open();
      await walkIn();
      one('book-new-patient').click();
      await settle();
      for (const [id, value] of [
        ['book-name-en', 'Adam Fawzy'],
        ['book-mobile', '01001234567'],
      ]) {
        const input = one(id).querySelector('input')!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      await settle();
      await choose('walkin-doctor', 'sara');
      await choose('book-type', 'new-visit');
      await save();
      expect(dialog()).toBeNull();
      expectFocusedCard('Adam Fawzy, 10:30–11:00, Sara Nabil, arrived en');
      expect(text('walkin-provisional')).toContain('Adam Fawzy is provisional en');
      one('walkin-dismiss').click();
      await settle();
      expect(all('walkin-provisional').length).toBe(0);
      expect(register).not.toHaveBeenCalled();
    });

    for (const view of ['week', 'month']) {
      it(`from another date in the ${view} view: reads today, then opens it in the Day view`, async () => {
        await open({ view });
        one('next').click();
        one('next').click();
        await settle();
        schedule.calls.reset();
        await walkIn();
        expect(schedule.calls.allArgs()).toEqual([['maadi', DATE, DATE]]);
        expect(options('walkin-doctor')).toContain('Sara Nabil: 10:30');
        await pick('Hana');
        await choose('walkin-doctor', 'sara');
        await choose('book-type', 'new-visit');
        await save();
        expect(book.calls.mostRecent().args[0]).toEqual(
          jasmine.objectContaining({ date: DATE, start: '10:30', walkIn: true }),
        );
        expect(text('date-title')).toMatch(/^Sunday,? 1 March 2026$/);
        expect(one('view').querySelector<HTMLInputElement>('input[value="day"]')!.checked).toBe(
          true,
        );
        expectFocusedCard('Hana Adel, 10:30–11:00, Sara Nabil, arrived en');
      });
    }

    it("today's schedule that cannot be read: says so, and can be tried again", async () => {
      await open();
      one('next').click();
      await settle();
      failToday = true;
      await walkIn();
      expect(all('walkin-today-error').length).toBe(1);
      expect(all('walkin-doctor').length).toBe(0);
      expect(saveDisabled()).toBe(true);
      one('walkin-today-retry').click();
      await settle();
      expect(options('walkin-doctor')).toContain('Sara Nabil: 10:30');
    });

    it('needs a patient, a doctor and a type', async () => {
      await open();
      await walkIn();
      await save();
      expect(book).not.toHaveBeenCalled();
      await pick('Hana');
      await save();
      expect(text('walkin-doctor')).toContain('doctor required en');
      expect(document.activeElement).toBe(select('walkin-doctor'));
      expect(book).not.toHaveBeenCalled();
    });

    it('taken meanwhile: reads today again, shows the new time and waits for a second Save', async () => {
      await open();
      await hanaWithSara();
      expect(nextTime()).toBe('10:30');
      await bookedBySomeoneElse('10:30');
      schedule.calls.reset();
      await save();

      expect(book).toHaveBeenCalledTimes(2);
      expect(schedule.calls.allArgs()).toEqual([['maadi', DATE, DATE]]);
      // Nothing was saved at another time, and nothing was lost.
      expect(dialog()).not.toBeNull();
      expect(nextTime()).toBe('11:00');
      expect(text('walkin-moved')).toBe('now 11:00, confirm en');
      expect(one('walkin-moved').querySelector('[role="alert"]')).not.toBeNull();
      expect(text('book-chosen-name')).toBe('Hana Adel');
      expect(document.activeElement).toBe(one('book-save'));
      expect(toasts()).toEqual([]);

      await save();
      expect(book).toHaveBeenCalledTimes(3);
      expect(book.calls.mostRecent().args[0]).toEqual(
        jasmine.objectContaining({ start: '11:00', patientId: 'p15', walkIn: true }),
      );
      expect(dialog()).toBeNull();
      expectFocusedCard('Hana Adel, 11:00–11:30, Sara Nabil, arrived en');
    });

    it('taken meanwhile, and nothing else is free: Save is disabled', async () => {
      await open({ time: '20:40' });
      await hanaWithSara();
      expect(nextTime()).toBe('20:30');
      await bookedBySomeoneElse('20:30');
      await save();
      expect(text('walkin-reason')).toBe('full en');
      expect(text('walkin-moved')).toBe('gone en');
      expect(saveDisabled()).toBe(true);
      await save();
      expect(book).toHaveBeenCalledTimes(2);
      expect(dialog()).not.toBeNull();
    });

    it('the time passed while the dialog was open: the new one is shown before it is saved', async () => {
      await open();
      await hanaWithSara();
      expect(nextTime()).toBe('10:30');
      now = '11:05';
      await save();
      expect(book).not.toHaveBeenCalled();
      expect(nextTime()).toBe('11:00');
      expect(text('walkin-moved')).toBe('now 11:00, confirm en');
      await save();
      expect(book).toHaveBeenCalledOnceWith(jasmine.objectContaining({ start: '11:00' }));
      expect(dialog()).toBeNull();
    });

    it('another refusal stays in the dialog', async () => {
      await open();
      await hanaWithSara();
      api.failNext('patient-overlap');
      await save();
      expect(dialog()).not.toBeNull();
      expect(text('book-problem')).toBe('patient overlap en');
      expect(all('walkin-moved').length).toBe(0);
    });
  });

  it('booking a chosen slot is not a walk-in', async () => {
    await open();
    one('schedule-grid').querySelector<HTMLElement>('[data-testid="book-slot"]')!.click();
    await settle();
    expect(clean(dialog()!.querySelector('h2')?.textContent)).toBe('book en');
    expect(text('book-save')).toBe('book it en');
    expect(all('walkin-doctor').length).toBe(0);
    expect(all('walkin-time').length).toBe(0);
    expect(all('book-slot-details').length).toBe(1);
  });

  it('Arabic: right to left, with the Arabic names', async () => {
    await open({ lang: 'ar' });
    expect(text('walk-in')).toBe('walk-in ar');
    await walkIn();
    expect(dialog()!.closest('[dir]')!.getAttribute('dir')).toBe('rtl');
    expect(options('walkin-specialty')).toEqual([
      'all specialties ar',
      'أمراض القلب',
      'طب الأطفال',
    ]);
    expect(options('walkin-doctor')).toContain('سارة نبيل: 10:30');
    expect(options('walkin-doctor')).toContain('ليلى حسن: full ar');
    await pick('هنا');
    await choose('walkin-doctor', 'sara');
    await choose('book-type', 'new-visit');
    // The time keeps its direction inside the Arabic text.
    expect(one('walkin-time').querySelector('bdi')!.textContent).toBe('10:30');
    await save();
    expectFocusedCard('هنا عادل, 10:30–11:00, سارة نبيل, arrived ar');
  });

  it('375 px: the dialog fits without scrolling sideways', async () => {
    await open();
    await walkIn();
    const wrapper = document.querySelector<HTMLElement>('.cdk-global-overlay-wrapper')!;
    wrapper.style.width = '375px';
    const pane = wrapper.querySelector<HTMLElement>('.cdk-overlay-pane')!;

    const expectFits = () => {
      const edge = pane.getBoundingClientRect();
      expect(edge.width).toBeLessThanOrEqual(375);
      expect(pane.scrollWidth).toBeLessThanOrEqual(pane.clientWidth);
      for (const item of pane.querySelectorAll<HTMLElement>('input, select, button, li, p')) {
        const box = item.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(Math.floor(edge.left));
        expect(box.right).toBeLessThanOrEqual(Math.ceil(edge.right));
      }
    };
    expectFits();
    await pick('Hana');
    await choose('walkin-doctor', 'sara');
    await choose('book-type', 'procedure');
    expectFits();
    await choose('walkin-doctor', 'laila');
    expectFits();
    wrapper.style.width = '';
  });
});
