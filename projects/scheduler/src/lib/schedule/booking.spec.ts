import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { ToastService } from '@clingrove/ui';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Subject, firstValueFrom, of, throwError } from 'rxjs';

import {
  FakeFailure,
  FakePatientLookup,
  FakePatients,
  FakeSchedulerApi,
} from '../../../testing/src/public-api';
import { NOW_TIME, TODAY } from '../configuration/closed-dates';
import { LookupPatient, PatientLookup } from '../data/patient-lookup';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { WeekPeriods } from '../data/scheduler.models';
import { SCHEDULER_ROUTES } from '../scheduler.routes';
import { preferencesKey } from './schedule-preferences';

/** A Sunday: sara works 10:00-14:00 and 18:00-21:00 in 30 minutes, booked at 10:00. */
const DATE = '2026-03-01';
const CENTERS: SchedulerCenter[] = [
  { id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' },
  { id: 'dokki', nameAr: 'الدقي', nameEn: 'Dokki' },
];

const texts = (lang: string) => ({
  common: { choose: `choose ${lang}`, actions: { cancel: `cancel ${lang}` } },
  errors: {
    appointment: {
      'slot-taken': `slot taken ${lang}`,
      'patient-overlap': `patient overlap ${lang}`,
      'not-bookable': `not bookable ${lang}`,
      'patient-inactive': `patient inactive ${lang}`,
    },
  },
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
        booked: `booked toast ${lang}`,
        chooseTime: `choose a time for {{patient}} ${lang}`,
        patient: {
          count: `found {{count}} ${lang}`,
          status: { PROVISIONAL: `provisional ${lang}`, INACTIVE: `inactive ${lang}` },
          inactive: `cannot be booked ${lang}`,
          required: `patient required ${lang}`,
          nameRequired: `name required ${lang}`,
        },
        type: {
          required: `type required ${lang}`,
          short: `usually {{slots}}, only {{free}} ${lang}`,
        },
        length: {
          minutes: '{{minutes}} min',
          limit: {
            BREAK: `break ${lang}`,
            BOOKED: `booked next ${lang}`,
            END_OF_HOURS: `end of hours ${lang}`,
          },
        },
      },
    },
  },
});

describe('Book an appointment', () => {
  const KEY = preferencesKey('book-user');
  let harness: RouterTestingHarness;
  let api: FakeSchedulerApi;
  let lookup: FakePatientLookup;
  let book: jasmine.Spy<SchedulerApi['bookAppointment']>;
  let schedule: jasmine.Spy<SchedulerApi['schedule']>;
  let search: jasmine.Spy<PatientLookup['search']>;
  let create: jasmine.Spy<PatientLookup['createProvisional']>;

  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(KEY);
  });

  async function open({
    lang = 'en' as Language,
    roles = ['RECEPTIONIST'],
    now = '08:00',
    /** Changes the fake data before the page reads it. */
    before = undefined as ((api: FakeSchedulerApi) => Promise<void>) | undefined,
  } = {}) {
    localStorage.setItem(KEY, JSON.stringify({ centerId: 'maadi', view: 'day' }));
    const patients = new FakePatients();
    const viewer = () => ({ roles, centerIds: CENTERS.map(({ id }) => id) });
    api = new FakeSchedulerApi({ viewer, delayMs: 0, today: DATE, patients });
    lookup = new FakePatientLookup({ viewer, delayMs: 0, patients });
    await before?.(api);
    book = spyOn(api, 'bookAppointment').and.callThrough();
    schedule = spyOn(api, 'schedule').and.callThrough();
    search = spyOn(lookup, 'search').and.callThrough();
    create = spyOn(lookup, 'createProvisional').and.callThrough();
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
              { provide: SCHEDULER_USER_ID, useValue: () => 'book-user' },
              { provide: SCHEDULER_USER_ROLES, useValue: () => roles },
            ],
            children: SCHEDULER_ROUTES,
          },
        ]),
        { provide: TODAY, useValue: () => DATE },
        { provide: NOW_TIME, useValue: () => now },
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
  const column = (doctorId: string) =>
    one('schedule-grid').querySelector<HTMLElement>(
      `[data-testid="day-column"][data-id="${doctorId}"]`,
    )!;
  const slotLabels = (doctorId: string) =>
    all('book-slot', column(doctorId)).map((button) => clean(button.getAttribute('aria-label')));
  const slotButton = (doctorId: string, start: string) => {
    const button = all('book-slot', column(doctorId)).find((item) =>
      clean(item.getAttribute('aria-label')).includes(`; ${start}`),
    );
    if (!button) {
      throw new Error(`No free slot at ${start} for ${doctorId}`);
    }
    return button;
  };
  const dialog = () => document.querySelector<HTMLElement>('clg-booking-dialog');
  const input = (id: string) => one(id).querySelector('input')!;
  const lengths = () => [...one('book-length').querySelectorAll('input')];
  const toasts = () => TestBed.inject(ToastService).toasts();

  async function openSlot(doctorId: string, start: string) {
    slotButton(doctorId, start).click();
    await settle();
  }

  async function type(id: string, value: string, ms = 10) {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
    await settle(ms);
  }

  /** Types and waits for longer than the pause before a request. */
  const find = (value: string) => type('book-query', value, 350);

  async function pick(name: string) {
    await find(name);
    one('book-result').click();
    await settle();
  }

  async function chooseType(id: string) {
    const select = one('book-type').querySelector('select')!;
    select.value = id;
    select.dispatchEvent(new Event('change'));
    await settle();
  }

  async function save() {
    one('book-save').click();
    await settle();
  }

  /** The highlighted card: it has the focus. */
  function expectFocusedCard(label: string) {
    const marked = document.querySelectorAll<HTMLElement>('li[aria-current="true"]');
    expect(marked.length).toBe(1);
    expect(text('card-label', marked[0])).toBe(label);
    expect(document.activeElement).toBe(marked[0]);
  }

  describe('free slots in the Day view', () => {
    it('are buttons for a receptionist, named by doctor, date and time', async () => {
      await open();
      // 10:00 is booked; the break from 14:00 to 18:00 and the times outside the hours are grey.
      expect(slotLabels('sara')).toEqual([
        'Sara Nabil; Sunday, 1 March 2026; 10:30–11:00',
        ...['11:00–11:30', '11:30–12:00', '12:00–12:30', '12:30–13:00'].map(
          (time) => `Sara Nabil; Sunday, 1 March 2026; ${time}`,
        ),
        ...['13:00–13:30', '13:30–14:00', '18:00–18:30', '18:30–19:00'].map(
          (time) => `Sara Nabil; Sunday, 1 March 2026; ${time}`,
        ),
        ...['19:00–19:30', '19:30–20:00', '20:00–20:30', '20:30–21:00'].map(
          (time) => `Sara Nabil; Sunday, 1 March 2026; ${time}`,
        ),
      ]);
      // A fully booked doctor has nothing to press, and neither has one who left the center.
      expect(all('book-slot', column('laila')).length).toBe(0);
      expect(all('book-slot', column('tamer')).length).toBe(0);
      // An appointment opens its details; it books nothing.
      for (const kind of ['appointment', 'grey']) {
        for (const item of all(kind, column('sara'))) {
          expect(item.querySelector('button:not([data-testid="open-appointment"])')).toBeNull();
        }
      }
      const button = slotButton('sara', '10:30');
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect(button.tabIndex).toBe(0);
    });

    it('a slot that is over is not a button; one that has begun still is', async () => {
      await open({ now: '12:10' });
      expect(slotLabels('sara')[0]).toContain('12:00–12:30');
      // The free slots of the morning are still drawn.
      expect(all('free', column('sara')).length).toBe(13);
    });

    it('nothing is a button on a past day', async () => {
      await open();
      one('previous').click();
      await settle();
      expect(all('free').length).toBeGreaterThan(0);
      expect(all('book-slot').length).toBe(0);
    });

    for (const roles of [['DOCTOR'], ['ORG_ADMIN'], ['ORG_ADMIN', 'DOCTOR']]) {
      it(`${roles.join(' + ')} sees no change`, async () => {
        await open({ roles });
        expect(all('free').length).toBeGreaterThan(0);
        expect(all('book-slot').length).toBe(0);
        // A doctor's own card opens its details; nothing books.
        expect(
          one('schedule-grid').querySelectorAll('li button:not([data-testid="open-appointment"])')
            .length,
        ).toBe(0);
      });
    }
  });

  describe('the dialog', () => {
    it('books a registered patient and moves to the new card', async () => {
      await open();
      await openSlot('sara', '10:30');
      expect(text('book-doctor')).toBe('Sara Nabil');
      expect(text('book-specialty')).toBe('Cardiology');
      expect(text('book-center')).toBe('Maadi');
      expect(text('book-date')).toBe('Sunday, 1 March 2026');
      expect(text('book-start')).toBe('10:30');
      // Read-only: the only fields are the search, the type and the length.
      expect(one('book-slot-details').querySelector('input, select, button')).toBeNull();
      expect(document.activeElement).toBe(input('book-query'));

      await find('Hana');
      expect(search).toHaveBeenCalledOnceWith({ nameEn: 'Hana' });
      expect(text('book-search-status')).toBe('found 1 en');
      expect(text('book-result-name')).toBe('Hana Adel');
      expect(text('book-result-mobile')).toBe('ends 115 en');
      // A registered patient has no badge.
      expect(all('book-result-status').length).toBe(0);
      one('book-result').click();
      await settle();
      expect(text('book-chosen-name')).toBe('Hana Adel');

      await chooseType('procedure');
      // The type's two slots of 30 minutes.
      expect(lengths().map((item) => item.checked)).toEqual([false, true, false, false]);
      expect(text('book-end')).toContain('11:30');
      expect(text('book-end')).toContain('60 min');
      await save();

      expect(book).toHaveBeenCalledOnceWith({
        centerId: 'maadi',
        doctorId: 'sara',
        date: DATE,
        start: '10:30',
        typeId: 'procedure',
        slots: 2,
        patientId: 'p15',
        walkIn: false,
      });
      expect(dialog()).toBeNull();
      expect(toasts().map(({ kind, messageKey }) => [kind, messageKey])).toEqual([
        ['success', 'scheduler.schedule.book.booked'],
      ]);
      // The card says the patient, the time, the doctor and the status, and nothing else.
      expectFocusedCard('Hana Adel, 10:30–11:30, Sara Nabil, booked en');
      // The page read the day again.
      expect(schedule.calls.count()).toBe(2);
    });

    it('keeps the name and the mobile out of the URL and the storage', async () => {
      await open();
      await openSlot('sara', '10:30');
      await find('01900000115');
      expect(search).toHaveBeenCalledOnceWith({ mobile: '01900000115' });
      one('book-result').click();
      await settle();
      await chooseType('new-visit');
      await save();
      expect(TestBed.inject(Router).url).toBe('/schedule');
      const stored = [localStorage, sessionStorage]
        .flatMap((storage) => Object.values({ ...storage }))
        .join(' ');
      expect(stored).not.toMatch(/Hana|هنا|0190|115|p15/);
    });

    it('marks a provisional and an inactive patient; an inactive one cannot be chosen', async () => {
      await open();
      await openSlot('sara', '10:30');
      await find('Selim');
      expect(text('book-result-status')).toBe('provisional en');
      expect(one('book-result').getAttribute('aria-disabled')).toBeNull();

      await find('Dina');
      expect(text('book-result-status')).toBe('inactive en');
      expect(text('book-result-inactive')).toBe('cannot be booked en');
      expect(one('book-result').getAttribute('aria-disabled')).toBe('true');
      one('book-result').click();
      await settle();
      expect(all('book-chosen').length).toBe(0);
      expect(all('book-result').length).toBe(1);

      await pick('Selim');
      expect(text('book-chosen-name')).toBe('Selim Ramy');
      expect(text('book-chosen-status')).toBe('provisional en');
      await chooseType('follow-up');
      await save();
      expect(book.calls.mostRecent().args[0].patientId).toBe('p16');
      expectFocusedCard('Selim Ramy, 10:30–11:00, Sara Nabil, booked en');
    });

    it('says when nobody is found, and waits for three characters', async () => {
      await open();
      await openSlot('sara', '10:30');
      await find('Zz');
      expect(search).not.toHaveBeenCalled();
      expect(all('book-search-empty').length).toBe(0);
      await find('Zzzz');
      expect(all('book-search-empty').length).toBe(1);
      expect(all('book-result').length).toBe(0);
      expect(text('book-search-status')).toBe('found 0 en');
      expect(all('book-new-patient').length).toBe(1);
    });

    it('searches after a pause, and only the last request counts', async () => {
      await open();
      await openSlot('sara', '10:30');
      const answers = [new Subject<LookupPatient[]>(), new Subject<LookupPatient[]>()];
      search.and.returnValues(...answers);
      const patient = (id: string, nameEn: string): LookupPatient => ({
        id,
        nameEn,
        nameAr: nameEn,
        status: 'REGISTERED',
        mobileLast3: '000',
      });

      await type('book-query', 'Han');
      await type('book-query', 'Hana');
      // Still within the pause: nothing was asked.
      expect(search).not.toHaveBeenCalled();
      await settle(350);
      expect(search).toHaveBeenCalledOnceWith({ nameEn: 'Hana' });
      expect(all('book-search-loading').length).toBe(1);

      await find('Selim');
      expect(search.calls.count()).toBe(2);
      // The answer of the first request comes late and is dropped.
      answers[0].next([patient('x1', 'Hana Late')]);
      await settle();
      expect(all('book-result').length).toBe(0);
      expect(all('book-search-loading').length).toBe(1);
      answers[1].next([patient('x2', 'Selim Last')]);
      await settle();
      expect(all('book-result-name').map((item) => item.textContent?.trim())).toEqual([
        'Selim Last',
      ]);
    });

    it('a search that fails says so and can be tried again', async () => {
      await open();
      await openSlot('sara', '10:30');
      search.and.returnValue(throwError(() => new Error('down')));
      await find('Hana');
      expect(all('book-search-error').length).toBe(1);
      expect(all('book-result').length).toBe(0);
      search.and.callThrough();
      one('book-search-retry').click();
      await settle();
      expect(all('book-search-error').length).toBe(0);
      expect(text('book-result-name')).toBe('Hana Adel');
    });

    it('needs a patient and a type', async () => {
      await open();
      await openSlot('sara', '10:30');
      await save();
      expect(text('input-error', one('book-query'))).toBe('patient required en');
      expect(document.activeElement).toBe(input('book-query'));
      await pick('Hana');
      await save();
      expect(text('select-error', one('book-type'))).toBe('type required en');
      expect(book).not.toHaveBeenCalled();
      expect(dialog()).not.toBeNull();
    });

    it('offers only the active types', async () => {
      await open();
      await openSlot('sara', '10:30');
      const options = [...one('book-type').querySelectorAll('option')].map(({ value }) => value);
      expect(options).toEqual(['', 'new-visit', 'follow-up', 'procedure']);
    });
  });

  describe('length', () => {
    const state = (): string[] => lengths().map((item) => (item.disabled ? 'off' : 'on'));

    it('every length fits in an empty morning', async () => {
      await open();
      await openSlot('hany', '10:00');
      expect(state()).toEqual(['on', 'on', 'on', 'on']);
      expect(all('book-limit').length).toBe(0);
      // One slot until a type is chosen.
      expect(lengths().map((item) => item.checked)).toEqual([true, false, false, false]);
      lengths()[3].click();
      await settle();
      expect(text('book-end')).toContain('12:00');
    });

    it('split shift: stops at the break', async () => {
      await open();
      await openSlot('sara', '13:00');
      expect(state()).toEqual(['on', 'on', 'off', 'off']);
      expect(text('book-limit')).toBe('break en');
      expect(lengths()[2].getAttribute('aria-describedby')).toBe('booking-length-limit');
      // The evening shift has its own slots.
      one('book-cancel').click();
      await settle();
      await openSlot('sara', '18:00');
      expect(state()).toEqual(['on', 'on', 'on', 'on']);
    });

    it('stops at the end of the working hours', async () => {
      await open();
      await openSlot('sara', '20:00');
      expect(state()).toEqual(['on', 'on', 'off', 'off']);
      expect(text('book-limit')).toBe('end of hours en');
    });

    it('stops at a booked time', async () => {
      await open({
        before: async (fake) => {
          await firstValueFrom(
            fake.bookAppointment({
              centerId: 'maadi',
              doctorId: 'sara',
              date: DATE,
              start: '12:00',
              typeId: 'new-visit',
              slots: 1,
              patientId: 'p15',
              walkIn: false,
            }),
          );
        },
      });
      await openSlot('sara', '10:30');
      expect(state()).toEqual(['on', 'on', 'on', 'off']);
      expect(text('book-limit')).toBe('booked next en');
    });

    it('a type that is too long for the place gets the longest length that fits', async () => {
      await open();
      await openSlot('sara', '20:30');
      await pick('Hana');
      await chooseType('procedure');
      expect(state()).toEqual(['on', 'off', 'off', 'off']);
      expect(lengths().map((item) => item.checked)).toEqual([true, false, false, false]);
      expect(text('book-type-short')).toBe('usually 2, only 1 en');
      expect(text('book-end')).toContain('21:00');
      await save();
      expect(book.calls.mostRecent().args[0].slots).toBe(1);
    });

    it('can be changed after the type set it', async () => {
      await open();
      await openSlot('hany', '10:00');
      await pick('Hana');
      await chooseType('procedure');
      lengths()[2].click();
      await settle();
      expect(text('book-end')).toContain('11:30');
      await save();
      expect(book.calls.mostRecent().args[0].slots).toBe(3);
      expectFocusedCard('Hana Adel, 10:00–11:30, Hany Samir, booked en');
    });

    const everyDay: WeekPeriods = Array.from({ length: 7 }, () => [{ from: '09:00', to: '12:00' }]);
    const cases = [
      {
        minutes: 20,
        end: '09:40',
        total: '40 min',
        last: '11:00',
        fits: ['on', 'on', 'on', 'off'],
      },
      {
        minutes: 30,
        end: '10:00',
        total: '60 min',
        last: '11:00',
        fits: ['on', 'on', 'off', 'off'],
      },
      {
        minutes: 45,
        end: '10:30',
        total: '90 min',
        last: '10:30',
        fits: ['on', 'on', 'off', 'off'],
      },
    ];
    for (const { minutes, end, total, last, fits } of cases) {
      it(`a doctor with ${minutes} minute slots`, async () => {
        await open({
          before: async (fake) => {
            const hours = await firstValueFrom(fake.doctorHours('mona', 'maadi'));
            await firstValueFrom(
              fake.saveDoctorHours({ ...hours, slotMinutes: minutes, days: everyDay }),
            );
          },
        });
        await openSlot('mona', '09:00');
        expect(state()).toEqual(['on', 'on', 'on', 'on']);
        await pick('Hana');
        await chooseType('procedure');
        expect(text('book-end')).toContain(end);
        expect(text('book-end')).toContain(total);
        await save();
        expectFocusedCard(`Hana Adel, 09:00–${end}, Mona Refaat, booked en`);

        await openSlot('mona', last);
        expect(state()).toEqual(fits);
        expect(text('book-limit')).toBe('end of hours en');
      });
    }
  });

  describe('new provisional', () => {
    async function fill(nameAr: string, nameEn: string, mobile: string) {
      await type('book-name-ar', nameAr);
      await type('book-name-en', nameEn);
      await type('book-mobile', mobile);
    }

    it('is added in the same dialog, for the center of the schedule, and booked', async () => {
      await open();
      await openSlot('sara', '10:30');
      await find('Zzzz');
      one('book-new-patient').click();
      await settle();
      // What was searched for starts the name.
      expect(input('book-name-en').value).toBe('Zzzz');
      expect(document.activeElement).toBe(input('book-name-ar'));
      await fill('', 'Adam Fawzy', '+20 100 123 4567');
      await chooseType('new-visit');
      await save();

      expect(create).toHaveBeenCalledOnceWith({
        nameEn: 'Adam Fawzy',
        mobile: '01001234567',
        centerId: 'maadi',
      });
      expect(book.calls.mostRecent().args[0].patientId).toBe('p18');
      expect(dialog()).toBeNull();
      expectFocusedCard('Adam Fawzy, 10:30–11:00, Sara Nabil, booked en');
    });

    it('a mobile that was searched for starts the mobile; an Arabic name alone is enough', async () => {
      await open();
      await openSlot('sara', '10:30');
      await find('01001234567');
      one('book-new-patient').click();
      await settle();
      expect(input('book-mobile').value).toBe('01001234567');
      await type('book-name-ar', 'آدم فوزي');
      await chooseType('new-visit');
      await save();
      expect(create).toHaveBeenCalledOnceWith({
        nameAr: 'آدم فوزي',
        mobile: '01001234567',
        centerId: 'maadi',
      });
      expect(dialog()).toBeNull();
    });

    it('needs one of the names and an Egyptian mobile', async () => {
      await open();
      await openSlot('sara', '10:30');
      one('book-new-patient').click();
      await settle();
      await chooseType('new-visit');
      await save();
      expect(text('input-error', one('book-name-ar'))).toBe('name required en');
      expect(all('input-error', one('book-mobile')).length).toBe(1);
      expect(document.activeElement).toBe(input('book-name-ar'));

      await fill('', 'Adam Fawzy', '0123');
      await save();
      expect(all('input-error', one('book-name-ar')).length).toBe(0);
      expect(all('input-error', one('book-mobile')).length).toBe(1);
      expect(create).not.toHaveBeenCalled();
      expect(book).not.toHaveBeenCalled();

      one('book-back-to-search').click();
      await settle();
      expect(all('book-query').length).toBe(1);
      expect(all('book-name-ar').length).toBe(0);
    });

    it('a booking that fails after the patient was added is tried again with the same patient', async () => {
      await open();
      await openSlot('sara', '10:30');
      one('book-new-patient').click();
      await settle();
      await fill('آدم فوزي', 'Adam Fawzy', '01001234567');
      await chooseType('new-visit');
      api.failNext('server');
      await save();

      expect(create.calls.count()).toBe(1);
      expect(book.calls.count()).toBe(1);
      expect(dialog()).not.toBeNull();
      // The new patient is the chosen patient now; the fields are gone.
      expect(text('book-chosen-name')).toBe('Adam Fawzy');
      expect(text('book-chosen-status')).toBe('provisional en');
      expect(all('book-name-ar').length).toBe(0);

      await save();
      expect(create.calls.count()).toBe(1);
      expect(book.calls.count()).toBe(2);
      expect(book.calls.argsFor(0)[0].patientId).toBe('p18');
      expect(book.calls.argsFor(1)[0].patientId).toBe('p18');
      expect(dialog()).toBeNull();
      expectFocusedCard('Adam Fawzy, 10:30–11:00, Sara Nabil, booked en');
    });

    it('a patient that cannot be added leaves the dialog as it is', async () => {
      await open();
      await openSlot('sara', '10:30');
      one('book-new-patient').click();
      await settle();
      await fill('', 'Adam Fawzy', '01001234567');
      await chooseType('new-visit');
      create.and.returnValue(throwError(() => new Error('down')));
      await save();
      expect(book).not.toHaveBeenCalled();
      expect(input('book-name-en').value).toBe('Adam Fawzy');
      expect(toasts().some(({ kind }) => kind === 'error')).toBeTrue();
    });
  });

  describe('a refused booking', () => {
    async function refused(failure: FakeFailure) {
      await open();
      await openSlot('sara', '10:30');
      await pick('Hana');
      await chooseType('procedure');
      api.failNext(failure);
      await save();
    }

    it('slot-taken: says so, reads the schedule again and keeps the patient and the type', async () => {
      await refused('slot-taken');
      expect(dialog()).toBeNull();
      expect(toasts().map(({ kind, messageKey }) => [kind, messageKey])).toEqual([
        ['error', 'errors.appointment.slot-taken'],
      ]);
      expect(schedule.calls.count()).toBe(2);
      expect(text('booking-draft')).toContain('choose a time for Hana Adel en');
      expect(document.activeElement).toBe(one('booking-draft'));

      // Another time: the patient and the type are there already.
      await openSlot('sara', '12:00');
      expect(text('book-chosen-name')).toBe('Hana Adel');
      expect(one('book-type').querySelector('select')!.value).toBe('procedure');
      expect(lengths().map((item) => item.checked)).toEqual([false, true, false, false]);
      await save();
      expect(book.calls.mostRecent().args[0]).toEqual(
        jasmine.objectContaining({ start: '12:00', patientId: 'p15', typeId: 'procedure' }),
      );
      expect(all('booking-draft').length).toBe(0);
      expectFocusedCard('Hana Adel, 12:00–13:00, Sara Nabil, booked en');
    });

    it('slot-taken: the kept booking can be dropped', async () => {
      await refused('slot-taken');
      one('booking-forget').click();
      await settle();
      expect(all('booking-draft').length).toBe(0);
      await openSlot('sara', '12:00');
      expect(all('book-chosen').length).toBe(0);
      expect(one('book-type').querySelector('select')!.value).toBe('');
    });

    for (const failure of ['patient-overlap', 'not-bookable', 'patient-inactive'] as const) {
      it(`${failure}: the message is inside the dialog`, async () => {
        await refused(failure);
        expect(dialog()).not.toBeNull();
        expect(text('book-problem')).toBe(`${failure.replace('-', ' ')} en`);
        expect(one('book-problem').querySelector('[role="alert"]')).not.toBeNull();
        // Nothing was lost, and nothing was said outside the dialog.
        expect(text('book-chosen-name')).toBe('Hana Adel');
        expect(one('book-type').querySelector('select')!.value).toBe('procedure');
        expect(toasts().length).toBe(0);
        expect(all('booking-draft').length).toBe(0);

        await save();
        expect(dialog()).toBeNull();
        expect(book.calls.count()).toBe(2);
      });
    }

    it('any other failure keeps the dialog and shows a toast', async () => {
      await refused('server');
      expect(dialog()).not.toBeNull();
      expect(all('book-problem').length).toBe(0);
      expect(toasts().map(({ kind }) => kind)).toEqual(['error']);
    });
  });

  it('a second click on Book does not book twice, and nothing closes the dialog meanwhile', async () => {
    await open();
    await openSlot('sara', '10:30');
    await pick('Hana');
    await chooseType('new-visit');
    const answer = new Subject<never>();
    book.and.returnValue(answer);
    one('book-save').click();
    one('book-save').click();
    await settle();
    one('book-save').click();
    one('book-cancel').click();
    one('dialog-close').click();
    await settle();
    expect(book.calls.count()).toBe(1);
    expect(dialog()).not.toBeNull();
    expect(one('book-save').getAttribute('aria-disabled')).toBe('true');
    expect(all('book-saving').length).toBe(1);
  });

  it('an automatic refresh neither closes nor resets the dialog', async () => {
    await open();
    await openSlot('sara', '10:30');
    await pick('Hana');
    await chooseType('procedure');
    lengths()[2].click();
    await settle();

    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(schedule.calls.count()).toBe(2);
    expect(schedule.calls.mostRecent().args[3]).toEqual({ refresh: true });
    // And one that fails.
    api.failNext('server');
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(schedule.calls.count()).toBe(3);

    expect(dialog()).not.toBeNull();
    expect(text('book-chosen-name')).toBe('Hana Adel');
    expect(one('book-type').querySelector('select')!.value).toBe('procedure');
    expect(lengths().map((item) => item.checked)).toEqual([false, false, true, false]);
    await save();
    expect(book.calls.mostRecent().args[0].slots).toBe(3);
    expect(dialog()).toBeNull();
  });

  it('keyboard: the search has the focus, Escape closes and gives it back to the slot', async () => {
    await open();
    const button = slotButton('sara', '10:30');
    button.focus();
    button.click();
    await settle();
    expect(document.activeElement).toBe(input('book-query'));
    // Enter in the form books: the button outside the form submits it.
    const submit = one('book-save');
    expect(submit.getAttribute('type')).toBe('submit');
    expect(submit.getAttribute('form')).toBe(dialog()!.querySelector('form')!.id);
    // Every result and length is reached with the keyboard.
    await find('Hana');
    expect(one('book-result').tagName).toBe('BUTTON');
    expect(lengths().every((item) => item.type === 'radio' && item.name === 'booking-length')).toBe(
      true,
    );
    one('book-result').click();
    await settle();
    // The result is gone: the focus goes on to the type.
    expect(document.activeElement).toBe(one('book-type').querySelector('select'));

    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );
    await settle();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(slotButton('sara', '10:30'));
    expect(book).not.toHaveBeenCalled();
  });

  it('Arabic: right to left, with the Arabic names', async () => {
    await open({ lang: 'ar' });
    const button = all('book-slot', column('sara'))[0];
    expect(clean(button.getAttribute('aria-label'))).toMatch(/^سارة نبيل; .*مارس.*; /);
    button.click();
    await settle();
    expect(dialog()!.closest('[dir]')!.getAttribute('dir')).toBe('rtl');
    expect(text('book-doctor')).toBe('سارة نبيل');
    expect(text('book-specialty')).toBe('أمراض القلب');
    expect(text('book-center')).toBe('المعادي');
    // The time keeps its direction inside the Arabic text.
    expect(one('book-start').querySelector('bdi')!.textContent).toBe('10:30');

    await find('هنا');
    expect(search).toHaveBeenCalledOnceWith({ nameAr: 'هنا' });
    expect(text('book-result-name')).toBe('هنا عادل');
    one('book-result').click();
    await settle();
    await chooseType('procedure');
    expect(
      [...one('book-type').querySelectorAll('option')].map((item) => clean(item.text)),
    ).toEqual(['choose ar', 'كشف جديد', 'متابعة', 'إجراء']);
    expect(text('book-limit')).toBe('');
    await save();
    expectFocusedCard('هنا عادل, 10:30–11:30, سارة نبيل, booked ar');
  });

  it('English: left to right', async () => {
    await open({ lang: 'en' });
    await openSlot('sara', '10:30');
    expect(dialog()!.closest('[dir]')!.getAttribute('dir')).toBe('ltr');
    await find('Dina');
    expect(text('book-result-name')).toBe('Dina Magdy');
  });

  it('375 px: the dialog fits without scrolling sideways', async () => {
    await open();
    await openSlot('sara', '13:00');
    const wrapper = document.querySelector<HTMLElement>('.cdk-global-overlay-wrapper')!;
    wrapper.style.width = '375px';
    const pane = wrapper.querySelector<HTMLElement>('.cdk-overlay-pane')!;

    const expectFits = () => {
      const edge = pane.getBoundingClientRect();
      expect(edge.width).toBeLessThanOrEqual(375);
      expect(pane.scrollWidth).toBeLessThanOrEqual(pane.clientWidth);
      for (const item of pane.querySelectorAll<HTMLElement>('input, select, button, dd, li, p')) {
        const box = item.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(Math.floor(edge.left));
        expect(box.right).toBeLessThanOrEqual(Math.ceil(edge.right));
      }
    };
    await find('a');
    await find('Khaled');
    expect(all('book-result').length).toBeGreaterThan(0);
    expectFits();
    one('book-new-patient').click();
    await settle();
    expectFits();
    wrapper.style.width = '';
  });
});
