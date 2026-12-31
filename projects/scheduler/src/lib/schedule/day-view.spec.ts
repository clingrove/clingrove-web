import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import { FakeSchedulerApi } from '../../../testing/src/public-api';
import { NOW_TIME, TODAY } from '../configuration/closed-dates';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { DoctorDay, Schedule, ScheduleDoctor } from '../data/scheduler.models';
import { AppointmentMove } from './appointment-move';
import { AppointmentOpener } from './appointment-opener';
import { RebookingStore } from './rebooking.store';
import { Booking } from './booking';
import { DayView } from './day-view';
import { ScheduleAccess } from './schedule-access';
import { GroupBy } from './schedule-preferences';
import { ScheduleStore } from './schedule.store';

const DATE = '2026-03-01';

// The real texts belong to the app; its own spec checks them.
const texts = (lang: string) => ({
  scheduler: {
    schedule: {
      dayView: {
        slot: `{{minutes}} min ${lang}`,
        free: `free ${lang}`,
        card: '{{patient}}, {{time}}, {{doctor}}, {{status}}',
        status: { BOOKED: `booked ${lang}`, ARRIVED: `arrived ${lang}` },
        grey: {
          OFF: `off ${lang}`,
          CENTER_CLOSED: `center closed ${lang}`,
          ABSENT: `absent ${lang}`,
          HOURS_NOT_SET: `not set ${lang}`,
          OUTSIDE_HOURS: `outside ${lang}`,
          BREAK: `break ${lang}`,
        },
      },
    },
  },
});

const doctor = (id: string, nameEn: string, nameAr: string, specialtyId: string) => ({
  id,
  nameEn,
  nameAr,
  specialtyId,
  active: true,
});

const DOCTORS: ScheduleDoctor[] = [
  doctor('ziad', 'Ziad', 'أحمد', 'cardiology'),
  doctor('mona', 'Mona', 'منى', 'cardiology'),
  doctor('adel', 'Adel', 'يوسف', 'pediatrics'),
];

const day = (doctorId: string, more: Partial<DoctorDay> = {}): DoctorDay => ({
  doctorId,
  date: DATE,
  state: 'WORKING',
  periods: [{ from: '09:00', to: '12:00' }],
  slotMinutes: 30,
  bookedCount: 0,
  freeCount: 0,
  appointments: [],
  ...more,
});

const DAYS: DoctorDay[] = [
  day('ziad', {
    slotMinutes: 10,
    periods: [
      { from: '09:00', to: '10:00' },
      { from: '11:00', to: '12:00' },
    ],
    appointments: [
      {
        id: 'a1',
        start: '09:10',
        end: '09:20',
        patientNameAr: 'عمر خالد',
        patientNameEn: 'Omar Khaled',
        status: 'ARRIVED',
        needsRebooking: false,
      },
    ],
  }),
  day('mona', { state: 'OFF', periods: [] }),
  day('adel', { slotMinutes: 45 }),
];

const schedule = (doctors = DOCTORS, days = DAYS): Schedule => ({
  centerId: 'maadi',
  from: DATE,
  to: DATE,
  specialties: [
    { id: 'cardiology', nameAr: 'أمراض القلب', nameEn: 'Cardiology', active: true },
    { id: 'pediatrics', nameAr: 'طب الأطفال', nameEn: 'Pediatrics', active: true },
  ],
  doctors,
  days,
});

describe('DayView', () => {
  let root: HTMLElement;

  async function open(
    data: Schedule = schedule(),
    {
      lang = 'en',
      groupBy = 'specialty',
      now = '09:30',
    }: { lang?: Language; groupBy?: GroupBy; now?: string } = {},
  ) {
    const api = new FakeSchedulerApi({ viewer: () => ({ roles: ['RECEPTIONIST'] }), delayMs: 0 });
    spyOn(api, 'schedule').and.returnValue(of(data));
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
        Booking,
        AppointmentMove,
        AppointmentOpener,
        RebookingStore,
        ScheduleAccess,
        ScheduleStore,
        { provide: SchedulerApi, useValue: api },
        {
          provide: SCHEDULER_CENTERS,
          useValue: of([{ id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' }]),
        },
        // Nothing is remembered for an unknown user.
        { provide: SCHEDULER_USER_ID, useValue: () => null },
        { provide: SCHEDULER_USER_ROLES, useValue: () => ['RECEPTIONIST'] },
        { provide: TODAY, useValue: () => DATE },
        { provide: NOW_TIME, useValue: () => now },
      ],
    });
    TestBed.inject(LanguageService).use(lang, false);
    const store = TestBed.inject(ScheduleStore);
    store.setView('day');
    store.setGroupBy(groupBy);
    const fixture = TestBed.createComponent(DayView);
    root = fixture.nativeElement;
    await fixture.whenStable();
    return fixture;
  }

  const all = (id: string, parent: ParentNode = root) => [
    ...parent.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
  ];
  /** Without the invisible characters around a time range. */
  const text = (element: Element) =>
    element
      .textContent!.replace(/[^\p{L}\p{N}\p{P}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  const textsOf = (id: string, parent?: ParentNode) => all(id, parent).map(text);
  const column = (id: string) =>
    root.querySelector<HTMLElement>(`[data-testid="day-column"][data-id="${id}"]`)!;

  it('by specialty: each specialty over its doctors', async () => {
    await open();
    expect(textsOf('column-heading')).toEqual(['Cardiology', 'Pediatrics']);
    expect(all('column-heading').map((item) => item.getAttribute('aria-colspan'))).toEqual([
      '2',
      '1',
    ]);
    expect(all('column-heading')[0].style.gridColumn).toContain('span 2');
    expect(textsOf('doctor-name')).toEqual(['Ziad', 'Mona', 'Adel']);
    expect(all('doctor-specialty').length).toBe(0);
    expect(textsOf('doctor-hours')).toEqual(['09:00–10:0011:00–12:00', 'off en', '09:00–12:00']);
    expect(textsOf('doctor-slot')).toEqual(['10 min en', '30 min en', '45 min en']);
  });

  it('by doctor: sorted by name in the active language, the specialty below', async () => {
    const fixture = await open(schedule(), { groupBy: 'doctor' });
    expect(all('column-heading').length).toBe(0);
    expect(textsOf('doctor-name')).toEqual(['Adel', 'Mona', 'Ziad']);
    expect(textsOf('doctor-specialty')).toEqual(['Pediatrics', 'Cardiology', 'Cardiology']);
    TestBed.inject(LanguageService).use('ar', false);
    await fixture.whenStable();
    expect(textsOf('doctor-name')).toEqual(['أحمد', 'منى', 'يوسف']);
    expect(all('day-column').map((item) => item.dataset['id'])).toEqual(['ziad', 'mona', 'adel']);
  });

  it('by day: the date over every doctor', async () => {
    await open(schedule(), { groupBy: 'day' });
    expect(textsOf('column-heading')).toEqual([jasmine.stringMatching(/^Sunday,? 1 March 2026$/)]);
    expect(all('doctor-specialty').length).toBe(3);
  });

  it('places blocks by minutes; a 10 minute slot is as high as a line', async () => {
    await open();
    const rem = (element: HTMLElement) => [element.style.top, element.style.height];
    expect(rem(all('appointment')[0])).toEqual(['1.25rem', '1.25rem']);
    expect(rem(all('free', column('adel'))[1])).toEqual(['5.625rem', '5.625rem']);
    expect(all('time-axis')[0].style.height).toBe('22.5rem');
    expect(textsOf('tick')).toEqual(['09:00', '10:00', '11:00']);
  });

  it('a card has the patient, time, doctor and status, once for a screen reader', async () => {
    await open();
    expect(textsOf('card-label')).toEqual(['Omar Khaled, 09:10–09:20, Ziad, arrived en']);
    expect(all('card')[0].getAttribute('aria-hidden')).toBe('true');
  });

  it('a card leaves out the doctor of its column; arrived is a pill in the color of the specialty', async () => {
    await open();
    const card = all('card')[0];
    expect(text(card)).toContain('Omar Khaled');
    expect(text(card)).not.toContain('Ziad');
    expect(textsOf('status')).toEqual(['arrived en']);
    // Cardiology is the first color.
    expect(all('status')[0].classList).toContain('bg-specialty-1');
    // Both are still said once, in the label.
    expect(textsOf('card-label')[0]).toContain('Ziad');
  });

  it('"booked" is the usual status: not on the card, still in its label', async () => {
    const data = structuredClone(schedule());
    for (const day of data.days) {
      day.appointments?.forEach((appointment) => (appointment.status = 'BOOKED'));
    }
    await open(data);
    expect(all('card').length).toBe(1);
    expect(all('status').length).toBe(0);
    expect(text(all('card')[0])).not.toContain('booked en');
    expect(textsOf('card-label')[0]).toContain('booked en');
  });

  it('today has a line at the current time in every column', async () => {
    await open(schedule(), { now: '10:00' });
    expect(all('now-line').length).toBe(all('day-column').length);
    // An hour after 09:00, at 0.125rem a minute.
    expect(all('now-line')[0].style.top).toBe('7.5rem');
    expect(all('now-mark').length).toBe(1);
  });

  it('there is no line outside the shown hours, or on another day', async () => {
    await open(schedule(), { now: '23:00' });
    expect(all('now-line').length).toBe(0);
    TestBed.resetTestingModule();
    await open({ ...schedule(), from: '2026-03-02', to: '2026-03-02' }, { now: '10:00' });
    TestBed.inject(ScheduleStore).move(1);
    await new Promise((resolve) => setTimeout(resolve));
    expect(all('now-line').length).toBe(0);
  });

  it('a user without names sees only that the time is booked', async () => {
    const busy = day('adel', {
      appointments: undefined,
      busyPeriods: [{ from: '09:00', to: '09:45' }],
    });
    await open(schedule([DOCTORS[2]], [busy]));
    expect(textsOf('busy')).toEqual(['09:00–09:45 booked en']);
    expect(all('appointment').length).toBe(0);
  });

  it('a card opens its details; for the desk a free slot that is not over books it', async () => {
    await open();
    expect(textsOf('free', column('adel'))[0]).toBe('free en 09:00–09:45');
    for (const item of all('day-column')) {
      expect(item.querySelectorAll('a, input').length).toBe(0);
      for (const button of item.querySelectorAll('button')) {
        const kind = button.parentElement?.dataset['testid'];
        expect(button.dataset['testid']).toBe(
          kind === 'appointment' ? 'open-appointment' : 'book-slot',
        );
        expect(kind === 'appointment' || kind === 'free').toBeTrue();
      }
    }
    // It is 09:30: ziad's 10 minute slots before that are over, 09:00 to 09:45 of adel is not.
    expect(textsOf('book-slot', column('ziad'))[0]).toBe('free en 09:30–09:40');
    expect(textsOf('book-slot', column('adel'))[0]).toBe('free en 09:00–09:45');
    expect(all('book-slot', column('mona')).length).toBe(0);
  });

  it('every grey area has its reason as text', async () => {
    const states = ['OFF', 'CENTER_CLOSED', 'ABSENT', 'HOURS_NOT_SET'] as const;
    const doctors = [...states, 'WORKING'].map((id) => doctor(id, id, id, 'cardiology'));
    await open(
      schedule(doctors, [
        ...states.map((state) => day(state, { state, periods: [] })),
        day('WORKING', {
          periods: [
            { from: '10:00', to: '11:00' },
            { from: '12:00', to: '13:00' },
          ],
          appointments: [{ ...DAYS[0].appointments![0], start: '09:00', end: '09:20' }],
        }),
      ]),
    );
    expect(states.map((state) => textsOf('grey', column(state)))).toEqual([
      ['off en'],
      ['center closed en'],
      ['absent en'],
      ['not set en'],
    ]);
    expect(textsOf('grey', column('WORKING'))).toEqual(['outside en', 'break en']);
  });

  it('links every column to its headers', async () => {
    await open();
    const [table] = root.querySelectorAll('[role="table"]');
    const rows = [...table.querySelectorAll('[role="row"]')];
    expect(rows.map((row) => row.children.length)).toEqual([3, 3, 4]);
    const names = all('day-column').map((cell) =>
      cell
        .querySelector('ul')!
        .getAttribute('aria-labelledby')!
        .split(' ')
        .map((id) => text(root.querySelector(`[id="${id}"]`)!)),
    );
    expect(names).toEqual([
      ['Cardiology', jasmine.stringMatching(/^Ziad/)],
      ['Cardiology', jasmine.stringMatching(/^Mona/)],
      ['Pediatrics', jasmine.stringMatching(/^Adel/)],
    ]);
    // Reachable by keyboard, to scroll it.
    expect(all('schedule-grid')[0].tabIndex).toBe(0);
  });

  it('15 doctors: every column keeps its minimum width', async () => {
    const doctors = Array.from({ length: 15 }, (_, i) =>
      doctor(`d${i}`, `Doctor ${i}`, `طبيب ${i}`, i < 8 ? 'cardiology' : 'pediatrics'),
    );
    await open(
      schedule(
        doctors,
        doctors.map(({ id }, i) => day(id, { slotMinutes: [10, 15, 20, 30][i % 4] })),
      ),
    );
    expect(all('day-column').length).toBe(15);
    const table = root.querySelector<HTMLElement>('[role="table"]')!;
    expect(table.style.minWidth).toBe('184rem');
    expect(table.style.gridTemplateColumns).toContain('repeat(15');
  });

  for (const { lang, dir, specialty, card, names } of [
    {
      lang: 'ar',
      dir: 'rtl',
      specialty: 'أمراض القلب',
      card: 'عمر خالد, 09:10–09:20, أحمد, arrived ar',
      names: ['أحمد', 'منى', 'يوسف'],
    },
    {
      lang: 'en',
      dir: 'ltr',
      specialty: 'Cardiology',
      card: 'Omar Khaled, 09:10–09:20, Ziad, arrived en',
      names: ['Ziad', 'Mona', 'Adel'],
    },
  ] as const) {
    it(`${lang}: ${dir}, names and texts in the language`, async () => {
      await open(schedule(), { lang });
      expect(getComputedStyle(root).direction).toBe(dir);
      expect(textsOf('column-heading')[0]).toBe(specialty);
      expect(textsOf('doctor-name')).toEqual([...names]);
      expect(textsOf('card-label')).toEqual([card]);
      expect(textsOf('grey', column('mona'))).toEqual([`off ${lang}`]);
    });
  }
});
