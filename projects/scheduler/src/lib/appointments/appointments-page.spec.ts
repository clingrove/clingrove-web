import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Observable, Subject, firstValueFrom, of, throwError } from 'rxjs';

import { FAKE_EMPTY_CENTER, FakeSchedulerApi } from '../../../testing/src/public-api';
import { NOW_TIME, TODAY } from '../configuration/closed-dates';
import { addDays } from '../data/schedule-time';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { AppointmentListQuery, AppointmentPage } from '../data/scheduler.models';
import { SCHEDULER_ROUTES } from '../scheduler.routes';
import { filtersKey, rangeProblem } from './appointment-filters';
import { PATIENT_PAUSE_MS } from './appointments-page';

const DATE = '2026-03-01';
const CENTERS: SchedulerCenter[] = [
  { id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' },
  { id: 'dokki', nameAr: 'الدقي', nameEn: 'Dokki' },
  { id: FAKE_EMPTY_CENTER, nameAr: 'فارغ', nameEn: 'Empty' },
];
const USER = 'list-user';

// The real texts belong to the app; its own spec checks them.
const texts = (lang: string) => ({
  common: { multiSelect: { count: '{{selected}} of {{total}}' } },
  scheduler: {
    eyebrow: `scheduling ${lang}`,
    appointments: {
      title: `appointments ${lang}`,
      range: {
        required: `both dates ${lang}`,
        order: `end before start ${lang}`,
        tooLong: `at most 31 days ${lang}`,
      },
      columns: { date: `date ${lang}`, patient: `patient ${lang}` },
      open: '{{patient}}, {{date}}, {{time}}',
      cancelReason: `why: {{reason}} ${lang}`,
      none: `none ${lang}`,
      failed: `failed ${lang}`,
    },
    schedule: {
      find: { mobile: `ends {{digits}} ${lang}` },
      rebooking: { badge: `rebook ${lang}` },
      details: {
        status: {
          BOOKED: `booked ${lang}`,
          ARRIVED: `arrived ${lang}`,
          CANCELLED: `cancelled ${lang}`,
        },
        cancelReason: { OTHER: `other ${lang}` },
        arrive: { action: `arrive ${lang}` },
      },
    },
  },
});

describe('Appointments list', () => {
  const KEY = filtersKey(USER);
  let harness: RouterTestingHarness;
  let api: FakeSchedulerApi;
  let list: jasmine.Spy<SchedulerApi['listAppointments']>;
  /** The fake's own answer, not counted as a request of the page. */
  let ask: SchedulerApi['listAppointments'];

  beforeEach(() => sessionStorage.removeItem(KEY));
  afterEach(() => {
    TestBed.resetTestingModule();
    sessionStorage.removeItem(KEY);
  });

  async function open({
    lang = 'en' as Language,
    roles = ['RECEPTIONIST'],
    saved = undefined as object | undefined,
    centers = CENTERS,
    /** Changes the fake data as a receptionist, before the page reads it. */
    before = undefined as ((api: FakeSchedulerApi) => Promise<unknown>) | undefined,
    /** Replaces the answers of the list. */
    answer = undefined as
      ((query: AppointmentListQuery) => Observable<AppointmentPage>) | undefined,
  } = {}) {
    if (saved) {
      sessionStorage.setItem(KEY, JSON.stringify(saved));
    }
    let acting = ['RECEPTIONIST'];
    const viewer = () => ({ roles: acting, centerIds: CENTERS.map(({ id }) => id) });
    api = new FakeSchedulerApi({ viewer, delayMs: 0, today: DATE });
    await firstValueFrom(api.schedule('maadi', DATE, DATE));
    await before?.(api);
    acting = roles;
    ask = api.listAppointments.bind(api);
    list = spyOn(api, 'listAppointments');
    if (answer) {
      list.and.callFake(answer);
    } else {
      list.and.callThrough();
    }
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: texts('ar'), en: texts('en') },
          translocoConfig: {
            availableLangs: ['ar', 'en'],
            defaultLang: 'ar',
            reRenderOnLangChange: true,
          },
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
              { provide: SCHEDULER_CENTERS, useValue: of(centers) },
              { provide: SCHEDULER_USER_ID, useValue: () => USER },
              { provide: SCHEDULER_USER_ROLES, useValue: () => roles },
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
    await harness.navigateByUrl('/appointments');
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
  const table = () => one('appointments-table');
  const rows = () => all('table-row', table());
  const cards = () => all('appointment-card');
  const row = (id: string) => {
    const found = table().querySelector<HTMLElement>(`button[data-appointment-id="${id}"]`);
    if (!found) {
      throw new Error(`No row for ${id}`);
    }
    return found;
  };
  /** The IDs of the listed appointments, in order. */
  const ids = () => all('open-appointment', table()).map((item) => item.dataset['appointmentId']);
  const lastQuery = () => list.calls.mostRecent().args[0];
  const dialog = () => document.querySelector<HTMLElement>('clg-appointment-details-dialog');
  const actions = () =>
    [...one('details-actions').querySelectorAll('button')].map((item) => item.dataset['testid']);
  const field = (id: string) => one(id).querySelector('input')!;
  const status = (name: string) =>
    all('filter-status').find((item) => item.dataset['status'] === name) as HTMLInputElement;

  async function click(element: HTMLElement) {
    element.click();
    await settle();
  }

  async function type(id: string, value: string, wait = true) {
    const input = field(id);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    if (wait) {
      await settle(id === 'filter-patient' ? PATIENT_PAUSE_MS : 10);
    }
  }

  /** What the server answers for a query, asked directly. */
  const expected = async (query: Partial<AppointmentListQuery>) => {
    const answer = await firstValueFrom(
      ask({
        centerId: 'maadi',
        from: DATE,
        to: DATE,
        doctorIds: [],
        statuses: [],
        page: 0,
        size: 100,
        ...query,
      }),
    );
    return answer.items;
  };

  const pageOf = (page: number, totalPages = 3): AppointmentPage => ({
    items: [
      {
        id: `x${page}`,
        centerId: 'maadi',
        doctorId: 'sara',
        date: DATE,
        start: '10:00',
        end: '10:30',
        slots: 1,
        typeId: 'new-visit',
        patientId: 'p1',
        patientNameAr: 'عمر خالد',
        patientNameEn: 'Omar Khaled',
        patientStatus: 'REGISTERED',
        mobileLast3: '101',
        status: 'BOOKED',
        walkIn: false,
        needsRebooking: false,
        version: 1,
      },
    ],
    page,
    size: 20,
    totalElements: totalPages * 20,
    totalPages,
  });

  describe('defaults', () => {
    it('asks for today, BOOKED and ARRIVED, the first page, and nothing about a patient', async () => {
      await open();
      expect(list).toHaveBeenCalledTimes(1);
      expect(lastQuery()).toEqual({
        centerId: 'maadi',
        from: DATE,
        to: DATE,
        doctorIds: [],
        statuses: ['BOOKED', 'ARRIVED'],
        page: 0,
        size: 20,
      });
      expect(field('filter-from').value).toBe(DATE);
      expect(field('filter-to').value).toBe(DATE);
      expect(status('BOOKED').checked).toBeTrue();
      expect(status('ARRIVED').checked).toBeTrue();
      expect(status('CANCELLED').checked).toBeFalse();
    });

    it('lists date, time, patient, doctor, specialty, type and status, soonest first', async () => {
      await open();
      const items = await expected({});
      expect(items.length).toBeGreaterThan(0);
      expect(ids()).toEqual(items.map(({ id }) => id));
      const first = rows()[0];
      expect(text('appointment-date', first)).toBe('Sunday, 1 March 2026');
      expect(text('appointment-time', first)).toBe(`${items[0].start}–${items[0].end}`);
      expect(text('open-appointment', first)).toBe(items[0].patientNameEn);
      expect(text('appointment-mobile', first)).toBe(`ends ${items[0].mobileLast3} en`);
      expect(text('appointment-doctor', first)).not.toBe('—');
      expect(text('appointment-specialty', first)).not.toBe('—');
      expect(text('appointment-type', first)).not.toBe('—');
      expect(one('appointment-status', first).dataset['status']).toBe(items[0].status);
    });

    it('never shows a full mobile number', async () => {
      await open();
      expect(harness.routeNativeElement?.textContent).not.toMatch(/01\d{9}/);
      expect(all('appointment-mobile').length).toBeGreaterThan(0);
    });
  });

  describe('filters', () => {
    it('center: asks for the other center, from page 1', async () => {
      await open({ answer: (query) => of(pageOf(query.page)) });
      await click(one('pagination-next'));
      expect(lastQuery().page).toBe(1);
      const select = one('filter-center').querySelector('select')!;
      select.value = 'dokki';
      select.dispatchEvent(new Event('change'));
      await settle();
      expect(lastQuery().centerId).toBe('dokki');
      expect(lastQuery().page).toBe(0);
    });

    it('from and to: asks for the chosen dates', async () => {
      await open();
      await type('filter-to', addDays(DATE, 6));
      expect(lastQuery().to).toBe(addDays(DATE, 6));
      await type('filter-from', addDays(DATE, 1));
      expect(lastQuery().from).toBe(addDays(DATE, 1));
      expect(ids()).toEqual(
        (await expected({ from: addDays(DATE, 1), to: addDays(DATE, 6) })).map(({ id }) => id),
      );
    });

    it('doctor: asks for the ticked doctors only', async () => {
      await open();
      await click(one('multi-select-button', one('filter-doctors')));
      const option = all('multi-select-option').find((item) => item.dataset['value'] === 'sara')!;
      await click(option);
      expect(lastQuery().doctorIds.length).toBeGreaterThan(0);
      expect(lastQuery().doctorIds).not.toContain('sara');
      const calls = list.calls.count();
      await click(one('multi-select-all'));
      expect(list.calls.count()).toBe(calls + 1);
      expect(lastQuery().doctorIds).toEqual([]);
      // None ticked: nothing to show, and nothing to ask.
      await click(one('multi-select-all'));
      expect(list.calls.count()).toBe(calls + 1);
      expect(all('appointments-empty').length).toBe(1);
    });

    it('status: CANCELLED can be added; the last status stays ticked', async () => {
      await open();
      await click(status('CANCELLED'));
      expect(lastQuery().statuses).toEqual(['BOOKED', 'ARRIVED', 'CANCELLED']);
      await click(status('BOOKED'));
      await click(status('ARRIVED'));
      expect(lastQuery().statuses).toEqual(['CANCELLED']);
      const calls = list.calls.count();
      await click(status('CANCELLED'));
      expect(status('CANCELLED').checked).toBeTrue();
      expect(list.calls.count()).toBe(calls);
    });

    it('needs rebooking: asks only for those, and marks them', async () => {
      await open();
      await type('filter-to', addDays(DATE, 14));
      expect('needsRebooking' in lastQuery()).toBeFalse();
      await click(one('filter-rebooking'));
      expect(lastQuery().needsRebooking).toBeTrue();
      expect(rows().length).toBeGreaterThan(0);
      for (const item of rows()) {
        expect(all('appointment-rebooking', item).length).toBe(1);
      }
    });

    it('patient: a name or a mobile goes into the body, after a pause', async () => {
      await open();
      await type('filter-to', addDays(DATE, 14));
      const calls = list.calls.count();
      await type('filter-patient', 'Om', false);
      await type('filter-patient', 'Oma', false);
      await type('filter-patient', 'Omar', false);
      await settle();
      // Still typing: nothing asked yet.
      expect(list.calls.count()).toBe(calls);
      await settle(PATIENT_PAUSE_MS);
      expect(list.calls.count()).toBe(calls + 1);
      expect(lastQuery().patient).toEqual({ nameEn: 'Omar' });
      expect(rows().length).toBeGreaterThan(0);
      for (const item of rows()) {
        expect(text('open-appointment', item)).toContain('Omar');
      }
      await type('filter-patient', '0190');
      expect(lastQuery().patient).toEqual({ mobile: '0190' });
      await type('filter-patient', 'عمر');
      expect(lastQuery().patient).toEqual({ nameAr: 'عمر' });
      // Too short to search by: the list without it.
      await type('filter-patient', 'O');
      expect('patient' in lastQuery()).toBeFalse();
    });

    it('patient: the last request wins over a slower earlier one', async () => {
      const answers: Subject<AppointmentPage>[] = [];
      await open({
        answer: () => {
          const answer = new Subject<AppointmentPage>();
          answers.push(answer);
          return answer;
        },
      });
      answers[0].next(pageOf(0, 1));
      await type('filter-patient', 'Omar');
      await type('filter-patient', 'Nour');
      expect(answers.length).toBe(3);
      answers[2].next({ ...pageOf(0, 1), items: [{ ...pageOf(0).items[0], id: 'late' }] });
      answers[1].next({ ...pageOf(0, 1), items: [{ ...pageOf(0).items[0], id: 'early' }] });
      await settle();
      expect(ids()).toEqual(['late']);
    });

    it('any filter change goes back to page 1', async () => {
      await open({ answer: (query) => of(pageOf(query.page)) });
      const changes: (() => Promise<void>)[] = [
        () => type('filter-to', addDays(DATE, 3)),
        () => type('filter-from', addDays(DATE, 1)),
        () => click(status('CANCELLED')),
        () => click(one('filter-rebooking')),
        () => type('filter-patient', 'Omar'),
      ];
      for (const change of changes) {
        await click(one('pagination-next'));
        expect(lastQuery().page).toBe(1);
        await change();
        expect(lastQuery().page).toBe(0);
      }
    });
  });

  describe('range', () => {
    it('31 days are asked for; 32 are refused with a message and no request', async () => {
      await open();
      await type('filter-to', addDays(DATE, 30));
      expect(all('range-error').length).toBe(0);
      expect(lastQuery().to).toBe(addDays(DATE, 30));
      const calls = list.calls.count();
      await type('filter-to', addDays(DATE, 31));
      expect(text('range-error')).toBe('at most 31 days en');
      expect(list.calls.count()).toBe(calls);
      expect(all('appointments-table').length).toBe(0);
      await type('filter-to', addDays(DATE, 2));
      expect(all('range-error').length).toBe(0);
      expect(list.calls.count()).toBe(calls + 1);
    });

    it('an end before the start, or a missing date, is refused too', async () => {
      await open();
      const calls = list.calls.count();
      await type('filter-to', addDays(DATE, -1));
      expect(text('range-error')).toBe('end before start en');
      await type('filter-to', '');
      expect(text('range-error')).toBe('both dates en');
      expect(list.calls.count()).toBe(calls);
    });

    it('counts both dates', () => {
      expect(rangeProblem('2026-03-01', '2026-03-31')).toBeNull();
      expect(rangeProblem('2026-03-01', '2026-04-01')).toBe('tooLong');
    });
  });

  describe('paging', () => {
    it('asks for the next page and another size with the same filters', async () => {
      await open({ answer: (query) => of(pageOf(query.page)) });
      await click(status('CANCELLED'));
      await click(one('pagination-next'));
      expect(lastQuery()).toEqual(
        jasmine.objectContaining({ page: 1, statuses: ['BOOKED', 'ARRIVED', 'CANCELLED'] }),
      );
      expect(ids()).toEqual(['x1']);
      const size = one('pagination-size') as HTMLSelectElement;
      size.value = '50';
      size.dispatchEvent(new Event('change'));
      await settle();
      expect(lastQuery()).toEqual(jasmine.objectContaining({ page: 0, size: 50 }));
    });
  });

  describe('states', () => {
    it('empty: says that nothing matches', async () => {
      await open({ saved: { centerId: FAKE_EMPTY_CENTER } });
      expect(lastQuery().centerId).toBe(FAKE_EMPTY_CENTER);
      expect(all('appointments-empty').length).toBe(1);
      expect(all('appointments-table').length).toBe(0);
    });

    it('error: says so, and Retry asks again with the same filters', async () => {
      let failures = 1;
      await open({
        answer: (query) => (failures-- > 0 ? throwError(() => new Error('down')) : ask(query)),
      });
      expect(all('appointments-error').length).toBe(1);
      expect(all('appointments-table').length).toBe(0);
      const failed = lastQuery();
      await click(one('appointments-retry'));
      expect(lastQuery()).toEqual(failed);
      expect(all('appointments-error').length).toBe(0);
      expect(rows().length).toBeGreaterThan(0);
    });

    it('no centers: says so and asks for nothing', async () => {
      await open({ centers: [] });
      expect(all('no-centers').length).toBe(1);
      expect(list).not.toHaveBeenCalled();
    });
  });

  describe('opening an appointment', () => {
    it('a row is a button: mouse and keyboard open the details, and the focus comes back', async () => {
      await open();
      const button = row('a1');
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect(button.tabIndex).toBe(0);
      button.focus();
      expect(document.activeElement).toBe(button);
      await click(button);
      expect(dialog()).not.toBeNull();
      expect(text('details-patient')).toBe('Omar Khaled');
      await click(one('details-close'));
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(row('a1'));
    });

    it('the list offers no Move: there is no calendar to choose a place on', async () => {
      await open();
      await click(row('a1'));
      expect(actions()).toEqual(['details-cancel', 'details-arrive', 'details-close']);
    });

    it('after "Mark as arrived" the list is read again with the same filters and page', async () => {
      await open();
      await click(one('filter-rebooking'));
      await click(one('filter-rebooking'));
      const before = lastQuery();
      const calls = list.calls.count();
      await click(row('a1'));
      await click(one('details-arrive'));
      await click(one('confirm-ok'));
      expect(list.calls.count()).toBe(calls + 1);
      expect(lastQuery()).toEqual(before);
      expect(dialog()).not.toBeNull();
      await click(one('details-close'));
      const status = one('appointment-status', row('a1').closest('tr')!);
      expect(status.dataset['status']).toBe('ARRIVED');
    });

    it('after a cancel the list is read again and the row is gone', async () => {
      await open();
      const before = lastQuery();
      const calls = list.calls.count();
      await click(row('a1'));
      await click(one('details-cancel'));
      await click(
        all('cancel-reason').find((item) => (item as HTMLInputElement).value === 'OTHER')!,
      );
      await click(one('cancel-confirm'));
      expect(dialog()).toBeNull();
      expect(list.calls.count()).toBe(calls + 1);
      expect(lastQuery()).toEqual(before);
      expect(ids()).not.toContain('a1');
    });
  });

  describe('cancelled', () => {
    const cancelFirst = async (fake: FakeSchedulerApi) => {
      const { id, version } = await firstValueFrom(fake.appointment('a1'));
      await firstValueFrom(fake.cancelAppointment(id, version, 'OTHER'));
    };

    it('comes only when asked for, shows its reason, and opens read-only', async () => {
      await open({ before: cancelFirst });
      expect(ids()).not.toContain('a1');
      await click(status('CANCELLED'));
      const line = row('a1').closest('tr')!;
      expect(one('appointment-status', line).dataset['status']).toBe('CANCELLED');
      expect(text('appointment-cancel-reason', line)).toBe('why: other en en');
      // The reason belongs to a cancelled appointment only.
      expect(all('appointment-cancel-reason', table()).length).toBe(1);
      await click(row('a1'));
      expect(actions()).toEqual(['details-close']);
    });
  });

  describe('a doctor', () => {
    it('sees only their own appointments, without a doctor filter, and reads only', async () => {
      await open({ roles: ['DOCTOR'] });
      await type('filter-to', addDays(DATE, 14));
      expect(all('filter-doctors').length).toBe(0);
      expect(lastQuery().doctorIds).toEqual([]);
      expect(rows().length).toBeGreaterThan(0);
      for (const item of rows()) {
        expect(text('appointment-doctor', item)).toBe('Sara Nabil');
      }
      await click(row('a1'));
      expect(actions()).toEqual(['details-close']);
    });

    it('who is an org admin too gets in as a doctor: own appointments, read-only', async () => {
      await open({
        roles: ['ORG_ADMIN', 'DOCTOR'],
        saved: { centerId: 'maadi', doctorIds: ['karim'] },
      });
      await type('filter-to', addDays(DATE, 14));
      expect(all('filter-doctors').length).toBe(0);
      // A doctor choice saved with another role is not sent.
      expect(lastQuery().doctorIds).toEqual([]);
      for (const item of rows()) {
        expect(text('appointment-doctor', item)).toBe('Sara Nabil');
      }
      await click(row('a1'));
      expect(actions()).toEqual(['details-close']);
    });
  });

  describe('privacy', () => {
    it('nothing personal in the URL, the history or storage; the filters stay for the session', async () => {
      await open();
      await type('filter-to', addDays(DATE, 14));
      await click(status('CANCELLED'));
      await type('filter-patient', 'Omar');
      await click(rows()[0].querySelector('button')!);
      await click(one('details-close'));
      await type('filter-patient', '01900000101');
      await settle(PATIENT_PAUSE_MS);

      expect(TestBed.inject(Router).url).toBe('/appointments');
      const kept = [
        location.href,
        JSON.stringify(history.state),
        ...[sessionStorage, localStorage].flatMap((storage) =>
          Array.from({ length: storage.length }, (_, i) => {
            const key = storage.key(i) ?? '';
            return key + storage.getItem(key);
          }),
        ),
      ].join(' ');
      for (const personal of ['Omar', 'Khaled', '01900000101', 'عمر']) {
        expect(kept).not.toContain(personal);
      }
      expect(JSON.parse(sessionStorage.getItem(KEY) ?? '{}')).toEqual({
        centerId: 'maadi',
        from: DATE,
        to: addDays(DATE, 14),
        doctorIds: null,
        statuses: ['BOOKED', 'ARRIVED', 'CANCELLED'],
        needsRebooking: false,
      });
    });

    it('opens again with the saved filters, and an empty patient field', async () => {
      await open({
        saved: {
          centerId: 'dokki',
          from: addDays(DATE, 1),
          to: addDays(DATE, 5),
          doctorIds: ['sara'],
          statuses: ['CANCELLED'],
          needsRebooking: true,
          patient: { nameEn: 'Omar' },
        },
      });
      expect(lastQuery()).toEqual({
        centerId: 'dokki',
        from: addDays(DATE, 1),
        to: addDays(DATE, 5),
        doctorIds: ['sara'],
        statuses: ['CANCELLED'],
        needsRebooking: true,
        page: 0,
        size: 20,
      });
      expect(field('filter-patient').value).toBe('');
    });
  });

  describe('languages', () => {
    it('Arabic: right to left, with Arabic names and texts', async () => {
      await open({ lang: 'ar' });
      const language = TestBed.inject(LanguageService);
      expect(language.direction()).toBe('rtl');
      expect(text('page-header-title')).toBe('appointments ar');
      const first = rows()[0];
      expect(text('open-appointment', first)).toBe((await expected({}))[0].patientNameAr);
      expect(text('appointment-status', first)).toMatch(/ ar$/);
      expect(text('appointment-doctor', row('a1').closest('tr')!)).toBe('سارة نبيل');

      language.use('en', false);
      await settle();
      expect(language.direction()).toBe('ltr');
      expect(text('page-header-title')).toBe('appointments en');
      expect(text('appointment-doctor', row('a1').closest('tr')!)).toBe('Sara Nabil');
      expect(text('appointment-status', rows()[0])).toMatch(/ en$/);
    });
  });

  describe('375 px', () => {
    it('every appointment is a card with the same content, shown instead of the table', async () => {
      await open();
      await type('filter-to', addDays(DATE, 14));
      // The tests load no styles: the classes say which of the two a narrow screen shows.
      expect(table().classList).toContain('max-md:hidden');
      expect(one('appointment-cards').classList).toContain('md:hidden');
      expect(cards().length).toBe(rows().length);
      expect(cards().length).toBeGreaterThan(0);
      cards().forEach((card, index) => {
        const line = rows()[index];
        expect(card.tagName).toBe('BUTTON');
        expect(card.dataset['appointmentId']).toBe(ids()[index]);
        for (const part of [
          'appointment-date',
          'appointment-time',
          'open-appointment',
          'appointment-mobile',
          'appointment-doctor',
          'appointment-specialty',
          'appointment-type',
          'appointment-status',
        ]) {
          expect(clean(card.textContent)).toContain(text(part, line));
        }
        expect(all('appointment-rebooking', card).length).toBe(
          all('appointment-rebooking', line).length,
        );
      });
      await click(cards()[0]);
      expect(dialog()).not.toBeNull();
    });
  });
});
