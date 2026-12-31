import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { ToastService } from '@clingrove/ui';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { firstValueFrom, of } from 'rxjs';

import { FAKE_FREE_PATIENT, FakePatients, FakeSchedulerApi } from '../../../testing/src/public-api';
import { NOW_TIME, TODAY } from '../configuration/closed-dates';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { SCHEDULER_ROUTES } from '../scheduler.routes';
import { preferencesKey } from './schedule-preferences';

/**
 * A Sunday. sara (cardiology, 30 minutes) has a1 at 10:00; hany (cardiology) is free today and
 * absent on Monday and Tuesday, with a13 on Monday; karim (pediatrics, 30 minutes) has a6 at 23:30;
 * laila (pediatrics, 20 minutes) is fully booked today; tamer has left, with a14 on Monday.
 */
const DATE = '2026-03-01';
const MONDAY = '2026-03-02';
const TUESDAY = '2026-03-03';
const CENTERS = [
  { id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' },
  { id: 'dokki', nameAr: 'الدقي', nameEn: 'Dokki' },
];
/** Every patient of the fake data. */
const NAMES = /Omar|Nour|Yasmine|Ziad|Farida|Malek|Jana|Hana/;

const texts = (lang: string) => ({
  scheduler: {
    schedule: {
      rebooking: { count: `{{count}} to rebook ${lang}` },
      dayView: { card: '{{patient}}' },
      book: { slot: 'book {{doctor}} {{time}}' },
      move: {
        action: `move ${lang}`,
        of: `move {{patient}} ${lang}`,
        bar: `moving bar ${lang}`,
        moving: `moving ${lang}`,
        stop: `stop ${lang}`,
        slot: `to {{doctor}} | {{date}} | {{time}} ${lang}`,
        title: `move? ${lang}`,
        from: `now ${lang}`,
        to: `new ${lang}`,
        keep: `keep ${lang}`,
        confirm: `confirm ${lang}`,
        listOffer: `more ${lang}`,
        listBack: `back ${lang}`,
      },
    },
  },
});

describe('Moving an appointment', () => {
  const KEY = preferencesKey('move-user');
  let harness: RouterTestingHarness;
  let api: FakeSchedulerApi;
  let read: jasmine.Spy<SchedulerApi['appointment']>;
  let move: jasmine.Spy<SchedulerApi['moveAppointment']>;
  let cancel: jasmine.Spy<SchedulerApi['cancelAppointment']>;
  let book: jasmine.Spy<SchedulerApi['bookAppointment']>;
  let schedule: jasmine.Spy<SchedulerApi['schedule']>;

  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(KEY);
  });

  async function open({
    lang = 'en' as Language,
    roles = ['RECEPTIONIST'],
    saved = {} as object,
    /** Changes the fake data as a receptionist, before the page reads it. */
    before = undefined as ((api: FakeSchedulerApi) => Promise<unknown>) | undefined,
  } = {}) {
    localStorage.setItem(KEY, JSON.stringify({ centerId: 'maadi', view: 'day', ...saved }));
    let acting = ['RECEPTIONIST'];
    const viewer = () => ({ roles: acting, centerIds: CENTERS.map(({ id }) => id) });
    api = new FakeSchedulerApi({ viewer, delayMs: 0, today: DATE, patients: new FakePatients() });
    // The center the page shows is looked up first.
    await firstValueFrom(api.schedule('maadi', DATE, DATE));
    await before?.(api);
    acting = roles;
    read = spyOn(api, 'appointment').and.callThrough();
    move = spyOn(api, 'moveAppointment').and.callThrough();
    cancel = spyOn(api, 'cancelAppointment').and.callThrough();
    book = spyOn(api, 'bookAppointment').and.callThrough();
    schedule = spyOn(api, 'schedule').and.callThrough();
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
              { provide: SCHEDULER_USER_ID, useValue: () => 'move-user' },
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

  // Dialogs are in the CDK overlay, outside the page.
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
  const columns = () => all('day-column').map((item) => item.dataset['id']);
  const column = (doctor: string) =>
    all('day-column').find((item) => item.dataset['id'] === doctor);
  /** The starts the appointment can be moved to, in a doctor's column. */
  const starts = (doctor: string) =>
    all('move-slot', column(doctor)).map((item) => item.dataset['slotStart']);
  const target = (doctor: string, start: string) => {
    const found = all('move-slot', column(doctor)).find(
      (item) => item.dataset['slotStart'] === start,
    );
    if (!found) {
      throw new Error(`${doctor} has no place at ${start}`);
    }
    return found;
  };
  const cards = () => [...document.querySelectorAll<HTMLElement>('button[data-appointment-id]')];
  const card = (id: string) => {
    const found = cards().find((item) => item.dataset['appointmentId'] === id);
    if (!found) {
      throw new Error(`No button for ${id}`);
    }
    return found;
  };
  const marked = () => document.querySelector<HTMLElement>('li[aria-current="true"]');
  const moving = () => all('move-bar').length === 1;
  const toasts = () =>
    TestBed.inject(ToastService)
      .toasts()
      .map(({ kind, messageKey }) => `${kind}: ${messageKey}`);

  async function click(element: HTMLElement) {
    element.click();
    await settle();
  }

  /** Opens the details of an appointment and presses "Move". */
  async function start(id: string) {
    await click(card(id));
    await click(one('details-move'));
  }

  /** Presses a place and answers the question. */
  async function moveTo(doctor: string, at: string, answer = 'move-confirm') {
    await click(target(doctor, at));
    await click(one(answer));
  }

  async function escape(on: EventTarget = document.body) {
    on.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    await settle();
  }

  const procedure = (fake: FakeSchedulerApi) =>
    firstValueFrom(
      fake.bookAppointment({
        centerId: 'maadi',
        doctorId: 'sara',
        date: DATE,
        start: '11:00',
        typeId: 'procedure',
        slots: 2,
        patientId: FAKE_FREE_PATIENT,
        walkIn: false,
      }),
    );

  describe('from the details', () => {
    it('another time: a bar, one question, one move request with the version', async () => {
      await open();
      await start('a1');
      expect(document.querySelector('clg-appointment-details-dialog')).toBeNull();
      expect(text('move-bar-patient')).toBe('Omar Khaled');
      expect(text('move-bar-doctor')).toBe('Sara Nabil');
      expect(text('move-bar-date')).toMatch(/1 March 2026/);
      expect(text('move-bar-time')).toContain('10:00');
      expect(document.activeElement).toBe(one('move-bar'));
      // Its own place is free for it, but pressing it would move nothing.
      expect(starts('sara')).not.toContain('10:00');
      expect(starts('sara')).toContain('10:30');
      expect(column('sara')!.querySelector('[data-own]')!.tagName).toBe('DIV');

      await click(target('sara', '11:00'));
      expect(text('move-patient')).toBe('Omar Khaled');
      expect(text('move-from-doctor')).toBe('Sara Nabil');
      expect(text('move-from-date')).toMatch(/1 March 2026/);
      expect(text('move-from-time')).toContain('10:00');
      expect(text('move-from-time')).toContain('10:30');
      expect(text('move-to-doctor')).toBe('Sara Nabil');
      expect(text('move-to-date')).toMatch(/1 March 2026/);
      expect(text('move-to-time')).toContain('11:00');
      expect(text('move-to-time')).toContain('11:30');
      expect(move).not.toHaveBeenCalled();

      schedule.calls.reset();
      await click(one('move-confirm'));
      expect(move).toHaveBeenCalledOnceWith('a1', 1, {
        doctorId: 'sara',
        date: DATE,
        start: '11:00',
      });
      // One request: never a cancel and a booking.
      expect(cancel).not.toHaveBeenCalled();
      expect(book).not.toHaveBeenCalled();
      expect(moving()).toBeFalse();
      expect(schedule).toHaveBeenCalledWith('maadi', DATE, DATE);
      expect(toasts()).toContain('success: scheduler.schedule.move.done');
      // The card at its new place is highlighted and has the focus.
      expect(marked()!.closest('[data-testid="day-column"]')).toBe(column('sara')!);
      expect(text('card-label', marked()!)).toBe('Omar Khaled');
      expect(document.activeElement).toBe(marked());
      expect((await firstValueFrom(api.appointment('a1'))).start).toBe('11:00');
      expect(all('move-list-offer').length).toBe(0);
    });

    it('another day: the dates stay available in move mode', async () => {
      await open();
      await start('a1');
      // Sara is off on Monday.
      await click(one('next'));
      expect(moving()).toBeTrue();
      expect(starts('sara')).toEqual([]);
      await click(one('next'));
      expect(text('date-title')).toMatch(/3 March 2026/);
      expect(starts('sara')).toContain('10:00');
      // Booked by someone else on that day.
      expect(starts('sara')).not.toContain('13:30');
      await click(target('sara', '10:00'));
      expect(text('move-from-date')).toMatch(/1 March 2026/);
      expect(text('move-to-date')).toMatch(/3 March 2026/);
      await click(one('move-confirm'));
      expect(move).toHaveBeenCalledOnceWith('a1', 1, {
        doctorId: 'sara',
        date: TUESDAY,
        start: '10:00',
      });
      expect(text('date-title')).toMatch(/3 March 2026/);
      expect(text('card-label', marked()!)).toBe('Omar Khaled');
    });

    it('a doctor with another slot length: one slot stays one slot, of 20 minutes', async () => {
      await open();
      await start('a6');
      expect(text('move-bar-doctor')).toBe('Karim Fouad');
      // Laila is fully booked today, and mona has no hours.
      expect(starts('laila')).toEqual([]);
      expect(starts('mona')).toEqual([]);
      expect(starts('karim')).toContain('09:30');
      await click(one('next'));
      await click(target('laila', '09:00'));
      expect(text('move-from-doctor')).toBe('Karim Fouad');
      expect(text('move-from-time')).toContain('23:30');
      expect(text('move-to-doctor')).toBe('Laila Hassan');
      expect(text('move-to-time')).toContain('09:00');
      expect(text('move-to-time')).toContain('09:20');
      await click(one('move-confirm'));
      expect(move).toHaveBeenCalledOnceWith('a6', 1, {
        doctorId: 'laila',
        date: MONDAY,
        start: '09:00',
      });
      const moved = await firstValueFrom(api.appointment('a6'));
      expect([moved.doctorId, moved.end, moved.slots]).toEqual(['laila', '09:20', 1]);
      expect(marked()!.closest('[data-testid="day-column"]')).toBe(column('laila')!);
    });

    it('2 slots: only starts with two free slots, its own ones included', async () => {
      let id = '';
      await open({ before: async (fake) => ({ id } = await procedure(fake)) });
      await start(id);
      expect(text('move-bar-time')).toContain('11:00');
      expect(text('move-bar-time')).toContain('12:00');
      const sara = starts('sara');
      // 10:00 is a1; 10:30 and 11:30 each use one of its own slots; 11:00 is where it is.
      expect(sara).not.toContain('10:00');
      expect(sara).toContain('10:30');
      expect(sara).not.toContain('11:00');
      expect(sara).toContain('11:30');
      expect(sara).toContain('13:00');
      // One slot is left before the break, and one before the end of the day.
      expect(sara).not.toContain('13:30');
      expect(sara).not.toContain('20:30');
      expect(starts('hany')).toContain('10:00');
      expect(starts('hany')).not.toContain('13:30');
      expect(column('sara')!.querySelectorAll('[data-own]').length).toBe(2);

      await click(target('sara', '11:30'));
      expect(text('move-to-time')).toContain('11:30');
      expect(text('move-to-time')).toContain('12:30');
      await click(one('move-confirm'));
      expect(move).toHaveBeenCalledOnceWith(id, 1, {
        doctorId: 'sara',
        date: DATE,
        start: '11:30',
      });
      const moved = await firstValueFrom(api.appointment(id));
      expect([moved.start, moved.end, moved.slots]).toEqual(['11:30', '12:30', 2]);
    });

    it('another specialty is refused: nothing of it can be pressed', async () => {
      await open();
      expect(all('book-slot').length).toBeGreaterThan(0);
      await start('a1');
      expect(starts('hany').length).toBeGreaterThan(0);
      expect(starts('karim')).toEqual([]);
      expect(starts('laila')).toEqual([]);
      // Neither booking nor the details of another appointment, in the middle of a move.
      expect(all('book-slot').length).toBe(0);
      expect(cards().length).toBe(0);
      await moveTo('hany', '10:00');
      expect(move).toHaveBeenCalledOnceWith('a1', 1, {
        doctorId: 'hany',
        date: DATE,
        start: '10:00',
      });
      expect(marked()!.closest('[data-testid="day-column"]')).toBe(column('hany')!);
    });
  });

  describe('from the needs-rebooking list', () => {
    it('moves an item and offers the list again while it has more', async () => {
      await open();
      await click(one('rebooking-list'));
      expect(all('rebooking-item').length).toBe(2);
      const buttons = all('rebooking-move');
      expect(buttons.length).toBe(2);
      expect(buttons[0].getAttribute('aria-label')).toBe('move Malek Hatem en');
      await click(buttons[0]);
      // The list has no version: the details are read first.
      expect(read).toHaveBeenCalledOnceWith('a13');
      expect(all('rebooking-item').length).toBe(0);
      expect(text('move-bar-patient')).toBe('Malek Hatem');
      expect(text('move-bar-doctor')).toBe('Hany Samir');
      expect(text('date-title')).toMatch(/2 March 2026/);
      // Hany is absent and sara is off on Monday.
      expect(all('move-slot').length).toBe(0);
      await click(one('next'));
      await moveTo('sara', '10:00');
      expect(move).toHaveBeenCalledOnceWith('a13', 1, {
        doctorId: 'sara',
        date: TUESDAY,
        start: '10:00',
      });
      expect(moving()).toBeFalse();
      expect(text('card-label', marked()!)).toBe('Malek Hatem');
      expect(text('rebooking-list')).toBe('1 to rebook en');
      expect(text('move-list-offer')).toContain('more en');
      await click(one('move-list-back'));
      expect(all('rebooking-patient').map((item) => item.textContent!.trim())).toEqual([
        'Jana Wael',
      ]);
      expect(all('move-list-offer').length).toBe(0);
    });

    it('until zero: the last one clears the counter, and no list is offered', async () => {
      await open({
        before: (fake) => firstValueFrom(fake.cancelAppointment('a14', 1, 'OTHER')),
      });
      cancel.calls.reset();
      expect(text('rebooking-list')).toBe('1 to rebook en');
      await click(one('rebooking-list'));
      await click(one('rebooking-move'));
      await click(one('next'));
      await moveTo('sara', '10:00');
      expect(text('rebooking-count')).toBe('0 to rebook en');
      expect(all('rebooking-list').length).toBe(0);
      expect(all('move-list-offer').length).toBe(0);
      expect((await firstValueFrom(api.appointment('a13'))).needsRebooking).toBeFalse();
      expect(cancel).not.toHaveBeenCalled();
    });

    it('an item still opens its day', async () => {
      await open();
      await click(one('rebooking-list'));
      await click(one('rebooking-item'));
      expect(moving()).toBeFalse();
      expect(text('card-label', marked()!)).toBe('Malek Hatem');
    });
  });

  describe('a refused move', () => {
    for (const kind of ['slot-taken', 'patient-overlap', 'not-bookable'] as const) {
      it(`${kind}: a message, the calendar is read again, move mode stays`, async () => {
        await open();
        await start('a1');
        await click(target('sara', '11:00'));
        schedule.calls.reset();
        api.failNext(kind);
        await click(one('move-confirm'));
        expect(move).toHaveBeenCalledTimes(1);
        expect(toasts()).toEqual([`error: errors.appointment.${kind}`]);
        expect(all('move-confirm').length).toBe(0);
        expect(schedule).toHaveBeenCalledWith('maadi', DATE, DATE);
        expect(moving()).toBeTrue();
        // Another place can be chosen at once.
        await moveTo('sara', '12:00');
        expect(move).toHaveBeenCalledTimes(2);
        expect(moving()).toBeFalse();
        expect((await firstValueFrom(api.appointment('a1'))).start).toBe('12:00');
      });
    }

    for (const { kind, message } of [
      { kind: 'status-changed', message: 'errors.appointment.status-changed' },
      { kind: 'stale', message: 'errors.common.precondition-failed' },
    ] as const) {
      it(`${kind}: a message, move mode ends, the details as they are now`, async () => {
        await open();
        await start('a1');
        await click(target('sara', '11:00'));
        read.calls.reset();
        schedule.calls.reset();
        api.failNext(kind);
        await click(one('move-confirm'));
        expect(toasts()).toEqual([`error: ${message}`]);
        expect(moving()).toBeFalse();
        expect(schedule).toHaveBeenCalledWith('maadi', DATE, DATE);
        expect(read).toHaveBeenCalledOnceWith('a1');
        expect(text('details-patient')).toBe('Omar Khaled');
        expect((await firstValueFrom(api.appointment('a1'))).start).toBe('10:00');
      });
    }

    it('the server fails: the question stays, to try again', async () => {
      await open();
      await start('a1');
      await click(target('sara', '11:00'));
      api.failNext('server');
      await click(one('move-confirm'));
      expect(all('move-failed').length).toBe(1);
      expect(moving()).toBeTrue();
      await click(one('move-confirm'));
      expect(move).toHaveBeenCalledTimes(2);
      expect(moving()).toBeFalse();
    });
  });

  describe('leaving move mode', () => {
    it('"Stop moving" changes nothing and gives the calendar back', async () => {
      await open();
      await start('a1');
      await click(one('move-stop'));
      expect(moving()).toBeFalse();
      expect(all('move-slot').length).toBe(0);
      expect(all('book-slot').length).toBeGreaterThan(0);
      expect(card('a1')).toBeTruthy();
      expect(document.activeElement).toBe(one('schedule-grid'));
      expect(move).not.toHaveBeenCalled();
    });

    it('keyboard: a place is a button, Escape closes the question first, then stops', async () => {
      await open();
      await start('a1');
      const place = target('sara', '11:00');
      expect(place.tagName).toBe('BUTTON');
      expect(place.getAttribute('aria-label')).toMatch(
        /^to Sara Nabil \| .*March 2026 \| 11:00 en$/,
      );
      place.focus();
      await click(place);
      await escape(one('move-confirm'));
      expect(all('move-confirm').length).toBe(0);
      expect(moving()).toBeTrue();
      await escape();
      expect(moving()).toBeFalse();
      expect(move).not.toHaveBeenCalled();
    });

    it('"Keep as it is" stays in move mode', async () => {
      await open();
      await start('a1');
      await moveTo('sara', '11:00', 'move-keep');
      expect(move).not.toHaveBeenCalled();
      expect(moving()).toBeTrue();
    });

    it('a refresh keeps move mode; leaving the page ends it, and nothing is stored', async () => {
      await open();
      const before = localStorage.getItem(KEY);
      await start('a1');
      schedule.calls.reset();
      // Coming back to the tab refreshes at once.
      document.dispatchEvent(new Event('visibilitychange'));
      await settle();
      expect(schedule).toHaveBeenCalledOnceWith('maadi', DATE, DATE, { refresh: true });
      expect(moving()).toBeTrue();
      expect(starts('sara')).toContain('11:00');
      // In memory only.
      expect(TestBed.inject(Router).url).toBe('/schedule');
      expect(localStorage.getItem(KEY)).toBe(before);
      const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
      expect(stored).not.toMatch(NAMES);
      expect(stored).not.toContain('"a1"');

      await harness.navigateByUrl('/configuration');
      await settle();
      await harness.navigateByUrl('/schedule');
      await settle();
      expect(moving()).toBeFalse();
      expect(all('move-slot').length).toBe(0);
      expect(card('a1')).toBeTruthy();
    });
  });

  describe('the lists and the view', () => {
    const saved = { view: 'week', specialtyIds: null, doctorIds: ['sara', 'karim'] };

    it('shows the doctors of the specialty in the day view, and restores both on stop', async () => {
      await open({ saved });
      const before = localStorage.getItem(KEY);
      expect(all('week-view').length + all('day-view').length).toBe(1);
      expect(all('day-view').length).toBe(0);
      await start('a1');
      expect(all('day-view').length).toBe(1);
      // Hany is of sara's specialty; laila and mona are not.
      expect(columns().sort()).toEqual(['hany', 'karim', 'sara']);
      // The center, the view and the lists are fixed meanwhile.
      const picker = one('center-picker').querySelector<HTMLSelectElement>('select')!;
      expect(picker.disabled).toBeTrue();
      expect(all('center-option').filter((item) => !(item as HTMLButtonElement).disabled)).toEqual(
        all('center-option').filter((item) => item.dataset['center'] === 'maadi'),
      );
      const views = [...one('view').querySelectorAll<HTMLInputElement>('input')];
      expect(views.every((item) => item.disabled)).toBeTrue();
      expect(
        all('doctor-filter-button').every((item) => (item as HTMLButtonElement).disabled),
      ).toBeTrue();
      expect(all('tree-doctor').every((item) => (item as HTMLInputElement).disabled)).toBeTrue();
      expect((one('find-appointment') as HTMLButtonElement).disabled).toBeTrue();
      expect(localStorage.getItem(KEY)).toBe(before);

      await click(one('move-stop'));
      expect(all('day-view').length).toBe(0);
      expect(picker.disabled).toBeFalse();
      expect(views.every((item) => !item.disabled)).toBeTrue();
      expect(localStorage.getItem(KEY)).toBe(before);
      await click(views.find((item) => item.value === 'day')!);
      expect(columns().sort()).toEqual(['karim', 'sara']);
    });

    it('after a move the lists are the user’s again, plus the doctor of the new place', async () => {
      await open({ saved: { ...saved, view: 'day' } });
      await start('a1');
      await moveTo('hany', '10:00');
      // As for an appointment from the search: its doctor is shown, and only them.
      expect(columns().sort()).toEqual(['hany', 'karim', 'sara']);
      expect(text('card-label', marked()!)).toBe('Omar Khaled');
      expect(localStorage.getItem(KEY)).not.toMatch(NAMES);
    });

    it('a move inside the shown doctors leaves the lists as they were', async () => {
      await open({ saved: { ...saved, view: 'day' } });
      const before = JSON.parse(localStorage.getItem(KEY)!);
      await start('a1');
      await moveTo('sara', '11:00');
      expect(columns().sort()).toEqual(['karim', 'sara']);
      const after = JSON.parse(localStorage.getItem(KEY)!);
      expect([after.specialtyIds, after.doctorIds]).toEqual([
        before.specialtyIds,
        before.doctorIds,
      ]);
    });
  });

  describe('roles', () => {
    const actions = () =>
      [...one('details-actions').querySelectorAll('button')].map((item) => item.dataset['testid']);

    it('the desk moves a booked appointment of today or later, not an arrived one', async () => {
      await open();
      await click(card('a1'));
      expect(actions()).toContain('details-move');
      await click(one('details-close'));
      await click(card('a5'));
      expect(text('details-patient')).not.toBe('');
      expect(actions()).not.toContain('details-move');
    });

    it('a doctor reads the details only', async () => {
      await open({ roles: ['DOCTOR'] });
      await click(card('a1'));
      expect(text('details-patient')).toBe('Omar Khaled');
      expect(actions()).toEqual(['details-close']);
    });

    it('an org admin who is a doctor does not move, in the details or in the list', async () => {
      await open({ roles: ['ORG_ADMIN', 'DOCTOR'] });
      await click(card('a1'));
      expect(actions()).toEqual(['details-close']);
      await click(one('details-close'));
      for (const list of all('rebooking-list').slice(0, 1)) {
        await click(list);
        expect(all('rebooking-item').length).toBeGreaterThan(0);
        expect(all('rebooking-move').length).toBe(0);
      }
      expect(all('move-slot').length).toBe(0);
    });
  });

  for (const { lang, dir, patient, doctor, other } of [
    { lang: 'ar', dir: 'rtl', patient: 'عمر خالد', doctor: 'سارة نبيل', other: 'هاني سمير' },
    { lang: 'en', dir: 'ltr', patient: 'Omar Khaled', doctor: 'Sara Nabil', other: 'Hany Samir' },
  ] as const) {
    it(`${lang}: ${dir}, the bar and the question in the language`, async () => {
      await open({ lang });
      await click(card('a1'));
      expect(text('details-move')).toBe(`move ${lang}`);
      await click(one('details-move'));
      const bar = one('move-bar');
      expect(getComputedStyle(bar).direction).toBe(dir);
      expect(bar.getAttribute('aria-label')).toBe(`moving bar ${lang}`);
      expect(text('move-bar-patient')).toBe(patient);
      expect(text('move-bar-doctor')).toBe(doctor);
      expect(text('move-stop')).toBe(`stop ${lang}`);
      const place = target('hany', '10:00');
      expect(place.getAttribute('aria-label')).toContain(`to ${other} | `);
      expect(place.getAttribute('aria-label')).toContain(` | 10:00 ${lang}`);
      await click(place);
      const form = one('move-form');
      expect(getComputedStyle(form).direction).toBe(dir);
      expect(text('move-patient')).toBe(patient);
      expect(text('move-from-doctor')).toBe(doctor);
      expect(text('move-to-doctor')).toBe(other);
      expect(text('move-to-time')).toContain('10:00');
      expect(text('move-to-time')).toContain('10:30');
      expect(text('move-keep')).toBe(`keep ${lang}`);
      expect(text('move-confirm')).toBe(`confirm ${lang}`);
      await click(one('move-confirm'));
      expect(move).toHaveBeenCalledOnceWith('a1', 1, {
        doctorId: 'hany',
        date: DATE,
        start: '10:00',
      });
      expect(text('card-label', marked()!)).toBe(patient);
    });
  }
});
