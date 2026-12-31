import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import { FakeSchedulerApi } from '../../../testing/src/public-api';
import { TODAY } from '../configuration/closed-dates';
import { datesBetween } from '../data/schedule-time';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { DoctorDay, Schedule, ScheduleAppointment, ScheduleDoctor } from '../data/scheduler.models';
import { AppointmentMove } from './appointment-move';
import { AppointmentOpener } from './appointment-opener';
import { RebookingStore } from './rebooking.store';
import { ScheduleAccess } from './schedule-access';
import { GroupBy } from './schedule-preferences';
import { ScheduleStore } from './schedule.store';
import { WeekView } from './week-view';

const SATURDAY = '2026-02-28';
/** Today. */
const SUNDAY = '2026-03-01';
const MONDAY = '2026-03-02';
const FRIDAY = '2026-03-06';

// The real texts belong to the app; its own spec checks them.
const texts = (lang: string) => ({
  scheduler: {
    schedule: {
      today: `today ${lang}`,
      dayView: {
        grey: {
          OFF: `off ${lang}`,
          CENTER_CLOSED: `center closed ${lang}`,
          ABSENT: `absent ${lang}`,
          HOURS_NOT_SET: `not set ${lang}`,
        },
      },
      weekView: {
        booked: `{{count}} booked ${lang}`,
        free: `{{count}} free ${lang}`,
        full: `full ${lang}`,
        more: `+{{count}} more ${lang}`,
        cell: {
          open: '{{doctor}} | {{date}} | {{booked}} booked | {{free}} free',
          past: '{{doctor}} | {{date}} | {{booked}} booked',
          grey: '{{doctor}} | {{date}} | {{reason}} | {{booked}} booked',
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

const appointment = (start: string, patientNameEn: string): ScheduleAppointment => ({
  id: start,
  start,
  end: start.replace(':00', ':30'),
  patientNameAr: `مريض ${start}`,
  patientNameEn,
  status: 'BOOKED',
  needsRebooking: false,
});

const NINE = appointment('09:00', 'Omar Khaled');
const TEN = appointment('10:00', 'Nour Sherif');
const ELEVEN = appointment('11:00', 'Yasmine Tarek');

/** A week of working days, closed on Friday; `changes` by "doctor date". */
function week(changes: Record<string, Partial<DoctorDay>> = {}): Schedule {
  return {
    centerId: 'maadi',
    from: SATURDAY,
    to: FRIDAY,
    specialties: [
      { id: 'cardiology', nameAr: 'أمراض القلب', nameEn: 'Cardiology', active: true },
      { id: 'pediatrics', nameAr: 'طب الأطفال', nameEn: 'Pediatrics', active: true },
    ],
    doctors: DOCTORS,
    days: DOCTORS.flatMap(({ id }) =>
      datesBetween(SATURDAY, FRIDAY).map((date) => ({
        doctorId: id,
        date,
        state: date === FRIDAY ? ('CENTER_CLOSED' as const) : ('WORKING' as const),
        periods: [],
        slotMinutes: 30,
        bookedCount: 0,
        freeCount: date === FRIDAY ? 0 : 6,
        appointments: [],
        ...changes[`${id} ${date}`],
      })),
    ),
  };
}

const CLOSED_ON_FRIDAY = Array.from({ length: 7 }, (_, i) =>
  i === 6 ? [] : [{ from: '09:00', to: '12:00' }],
);

describe('WeekView', () => {
  let root: HTMLElement;
  let store: ScheduleStore;

  async function open(
    data: Schedule = week(),
    {
      lang = 'en',
      groupBy = 'specialty',
      centerDays = CLOSED_ON_FRIDAY,
    }: { lang?: Language; groupBy?: GroupBy; centerDays?: typeof CLOSED_ON_FRIDAY | null } = {},
  ) {
    const api = new FakeSchedulerApi({ viewer: () => ({ roles: ['RECEPTIONIST'] }), delayMs: 0 });
    spyOn(api, 'schedule').and.returnValue(of(data));
    spyOn(api, 'centerConfig').and.returnValue(
      of({ centerId: 'maadi', defaultSlotMinutes: 30, days: centerDays, version: 1 }),
    );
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
        { provide: TODAY, useValue: () => SUNDAY },
      ],
    });
    TestBed.inject(LanguageService).use(lang, false);
    store = TestBed.inject(ScheduleStore);
    store.setGroupBy(groupBy);
    const fixture = TestBed.createComponent(WeekView);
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
      .textContent!.replace(/[^\p{L}\p{N}\p{P}\p{Sm}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  const textsOf = (id: string, parent?: ParentNode) => all(id, parent).map(text);
  const dates = () => all('week-row').map((row) => row.dataset['date']);
  const cell = (id: string, date: string) =>
    root.querySelector<HTMLElement>(
      `[data-date="${date}"] [data-testid="week-cell"][data-id="${id}"]`,
    )!;

  it('has a row per day from Saturday and a cell per doctor', async () => {
    await open();
    expect(dates()).toEqual(datesBetween(SATURDAY, '2026-03-05'));
    const rows = [...root.querySelectorAll('[role="table"] [role="row"]')];
    expect(rows.map((row) => row.children.length)).toEqual([3, 3, 4, 4, 4, 4, 4, 4]);
    expect(textsOf('week-day')[0]).toBe('Saturday 28 Feb');
  });

  it('marks today, as text too', async () => {
    await open();
    expect(all('today-mark').length).toBe(1);
    const today = all('week-day').filter((day) => day.getAttribute('aria-current') === 'date');
    expect(today.map(text)).toEqual(['Sunday 1 Mar today en']);
  });

  it('shows the counts of the server, not its own', async () => {
    await open(
      week({ [`ziad ${MONDAY}`]: { bookedCount: 9, freeCount: 4, appointments: [NINE, TEN] } }),
    );
    const monday = cell('ziad', MONDAY);
    expect(textsOf('cell-booked', monday)).toEqual(['9 booked en']);
    expect(textsOf('cell-free', monday)).toEqual(['4 free en']);
    expect(textsOf('cell-more', monday)).toEqual(['+7 more en']);
  });

  it('a past day has no free count, and no count of nothing; today has', async () => {
    await open(week({ [`mona ${SATURDAY}`]: { bookedCount: 1, appointments: [NINE] } }));
    expect(all('cell-free', cell('ziad', SATURDAY)).length).toBe(0);
    expect(all('cell-booked', cell('ziad', SATURDAY)).length).toBe(0);
    // What was booked on a past day is still counted, shown and opened.
    expect(textsOf('cell-booked', cell('mona', SATURDAY))).toEqual(['1 booked en']);
    expect(textsOf('cell-appointment', cell('mona', SATURDAY)).length).toBe(1);
    expect(
      cell('mona', SATURDAY).querySelector<HTMLButtonElement>('[data-testid="week-cell-day"]')!
        .disabled,
    ).toBeFalse();
    expect(textsOf('cell-free', cell('ziad', SUNDAY))).toEqual(['6 free en']);
  });

  it('a day without a free place says "full" in place of 0, and keeps the booked count', async () => {
    await open(week({ [`ziad ${MONDAY}`]: { freeCount: 0, bookedCount: 6 } }));
    expect(textsOf('cell-free', cell('ziad', MONDAY))).toEqual(['full en']);
    expect(textsOf('cell-booked', cell('ziad', MONDAY))).toEqual(['6 booked en']);
    expect(all('cell-bar', cell('ziad', MONDAY))[0].firstElementChild!.classList).toContain(
      'bg-capacity-full',
    );
  });

  describe('appointments', () => {
    for (const { name, list, shown, more } of [
      { name: 'none', list: [], shown: [], more: [] },
      {
        name: 'two, by time',
        list: [TEN, NINE],
        shown: ['Omar Khaled 09:00–09:30', 'Nour Sherif 10:00–10:30'],
        more: [],
      },
      {
        name: 'three: the first two by time and the number of the others',
        list: [ELEVEN, TEN, NINE],
        shown: ['Omar Khaled 09:00–09:30', 'Nour Sherif 10:00–10:30'],
        more: ['+1 more en'],
      },
    ]) {
      it(name, async () => {
        await open(week({ [`ziad ${MONDAY}`]: { bookedCount: list.length, appointments: list } }));
        // The patient and the time, nothing else.
        expect(textsOf('cell-appointment', cell('ziad', MONDAY))).toEqual(shown);
        expect(textsOf('cell-more', cell('ziad', MONDAY))).toEqual(more);
      });
    }

    it('a user without names sees the counts only', async () => {
      await open(
        week({
          [`ziad ${MONDAY}`]: {
            bookedCount: 3,
            appointments: undefined,
            busyPeriods: [{ from: '09:00', to: '09:30' }],
          },
        }),
      );
      expect(textsOf('cell-booked', cell('ziad', MONDAY))).toEqual(['3 booked en']);
      expect(textsOf('cell-free', cell('ziad', MONDAY))).toEqual(['6 free en']);
      expect(all('cell-appointment', cell('ziad', MONDAY)).length).toBe(0);
    });
  });

  describe('a weekday the center never opens', () => {
    it('is shown when it has an appointment', async () => {
      await open(week({ [`ziad ${FRIDAY}`]: { bookedCount: 1, appointments: [NINE] } }));
      expect(dates()).toContain(FRIDAY);
      expect(textsOf('cell-appointment', cell('ziad', FRIDAY))).toEqual([
        'Omar Khaled 09:00–09:30',
      ]);
    });

    it('is not mistaken for a closed date on an open weekday', async () => {
      const closed = { state: 'CENTER_CLOSED', freeCount: 0 } as const;
      await open(
        week(Object.fromEntries(DOCTORS.map(({ id }) => [`${id} ${MONDAY}`, closed] as const))),
      );
      expect(dates()).toContain(MONDAY);
      expect(dates()).not.toContain(FRIDAY);
    });

    it('is not known without the hours of the center: all seven days', async () => {
      await open(week(), { centerDays: null });
      expect(dates().length).toBe(7);
    });
  });

  for (const [state, reason] of [
    ['OFF', 'off en'],
    ['CENTER_CLOSED', 'center closed en'],
    ['ABSENT', 'absent en'],
    ['HOURS_NOT_SET', 'not set en'],
  ] as const) {
    it(`${state} is grey with its reason, and still shows appointments`, async () => {
      await open(
        week({
          [`ziad ${MONDAY}`]: { state, freeCount: 0 },
          [`mona ${MONDAY}`]: { state, freeCount: 0, bookedCount: 1, appointments: [NINE] },
        }),
      );
      const empty = cell('ziad', MONDAY);
      expect(empty.dataset['reason']).toBe(state);
      // One gray for every reason; absent keeps its own, under the stripes.
      expect(empty.classList).toContain(state === 'ABSENT' ? 'bg-ink-100' : 'bg-unavailable');
      expect(textsOf('cell-reason', empty)).toEqual([reason]);
      const booked = cell('mona', MONDAY);
      expect(textsOf('cell-reason', booked)).toEqual([reason]);
      expect(textsOf('cell-booked', booked)).toEqual(['1 booked en']);
      expect(all('cell-free', booked).length).toBe(0);
      expect(textsOf('cell-appointment', booked)).toEqual(['Omar Khaled 09:00–09:30']);
      expect(textsOf('cell-label', booked)[0]).toMatch(
        new RegExp(`^Mona \\| Monday,? 2 March 2026 \\| ${reason} \\| 1 booked$`),
      );
    });
  }

  it('the label of a cell says the doctor, the date and the counts', async () => {
    await open(week({ [`ziad ${MONDAY}`]: { bookedCount: 2, freeCount: 4 } }));
    expect(textsOf('cell-label', cell('ziad', MONDAY))[0]).toMatch(
      /^Ziad \| Monday,? 2 March 2026 \| 2 booked \| 4 free$/,
    );
    expect(textsOf('cell-label', cell('ziad', SATURDAY))[0]).toMatch(
      /^Ziad \| Saturday,? 28 February 2026 \| 0 booked$/,
    );
  });

  it('a cell opens its day and keeps the selections', async () => {
    await open(week(), { groupBy: 'doctor' });
    store.setDoctors(['ziad', 'adel']);
    all('week-cell-day', cell('ziad', MONDAY))[0].click();
    expect(store.view()).toBe('day');
    expect(store.date()).toBe(MONDAY);
    expect(store.centerId()).toBe('maadi');
    expect(store.groupBy()).toBe('doctor');
    expect(store.selectedDoctorIds()).toEqual(['ziad', 'adel']);
  });

  it('by specialty: each specialty over its doctors', async () => {
    await open();
    expect(textsOf('column-heading')).toEqual(['Cardiology', 'Pediatrics']);
    expect(textsOf('doctor-name')).toEqual(['Ziad', 'Mona', 'Adel']);
    expect(all('doctor-specialty').length).toBe(0);
  });

  it('by doctor: sorted by name, the specialty below, cells under their doctor', async () => {
    await open(week(), { groupBy: 'doctor' });
    expect(all('column-heading').length).toBe(0);
    expect(textsOf('doctor-name')).toEqual(['Adel', 'Mona', 'Ziad']);
    expect(textsOf('doctor-specialty')).toEqual(['Pediatrics', 'Cardiology', 'Cardiology']);
    expect(all('week-cell', all('week-row')[0]).map((item) => item.dataset['id'])).toEqual([
      'adel',
      'mona',
      'ziad',
    ]);
  });

  it('by day: the rows are the days, so every doctor has one column', async () => {
    await open(week(), { groupBy: 'day' });
    expect(all('column-heading').length).toBe(0);
    expect(textsOf('doctor-name')).toEqual(['Ziad', 'Mona', 'Adel']);
    expect(all('doctor-specialty').length).toBe(3);
  });

  for (const { lang, dir, specialty, name, weekday, patient } of [
    {
      lang: 'ar',
      dir: 'rtl',
      specialty: 'أمراض القلب',
      name: 'أحمد',
      weekday: 'السبت',
      patient: 'مريض 09:00 09:00–09:30',
    },
    {
      lang: 'en',
      dir: 'ltr',
      specialty: 'Cardiology',
      name: 'Ziad',
      weekday: 'Saturday',
      patient: 'Omar Khaled 09:00–09:30',
    },
  ] as const) {
    it(`${lang}: ${dir}, names, dates and texts in the language`, async () => {
      await open(
        week({
          [`ziad ${MONDAY}`]: { bookedCount: 1, appointments: [NINE] },
          [`mona ${MONDAY}`]: { state: 'OFF' },
        }),
        { lang },
      );
      expect(getComputedStyle(root).direction).toBe(dir);
      expect(textsOf('column-heading')[0]).toBe(specialty);
      expect(textsOf('doctor-name')[0]).toBe(name);
      expect(textsOf('week-day')[0]).toContain(weekday);
      expect(textsOf('cell-appointment')).toEqual([patient]);
      expect(textsOf('cell-booked', cell('ziad', MONDAY))).toEqual([`1 booked ${lang}`]);
      expect(textsOf('cell-reason', cell('mona', MONDAY))).toEqual([`off ${lang}`]);
    });
  }
});
