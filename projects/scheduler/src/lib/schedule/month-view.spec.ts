import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import { FakeSchedulerApi } from '../../../testing/src/public-api';
import { TODAY } from '../configuration/closed-dates';
import { datesBetween, monthRange } from '../data/schedule-time';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { DoctorDay, Schedule, ScheduleDoctor } from '../data/scheduler.models';
import { MonthView } from './month-view';
import { ScheduleAccess } from './schedule-access';
import { GroupBy } from './schedule-preferences';
import { ScheduleStore } from './schedule.store';

const TODAY_DATE = '2026-03-01';
const MONDAY = '2026-03-02';

// The real texts belong to the app; its own spec checks them.
const texts = (lang: string) => ({
  scheduler: {
    schedule: {
      monthView: {
        closed: `closed ${lang}`,
        more: `+{{count}} more ${lang}`,
        day: {
          open: '{{date}} | {{total}} booked',
          closed: '{{date}} | closed | {{total}} booked',
        },
      },
    },
  },
});

const SPECIALTIES = [1, 2, 3, 4, 5, 6].map((n) => ({
  id: `s${n}`,
  nameAr: `تخصص ${n}`,
  nameEn: `Specialty ${n}`,
  active: true,
}));

const doctor = (id: string, nameEn: string, nameAr: string, specialtyId: string) => ({
  id,
  nameEn,
  nameAr,
  specialtyId,
  active: true,
});

/** Two in the first specialty, one in each other one. */
const DOCTORS: ScheduleDoctor[] = [
  doctor('ziad', 'Ziad', 'أحمد', 's1'),
  doctor('mona', 'Mona', 'منى', 's1'),
  doctor('adel', 'Adel', 'يوسف', 's2'),
  doctor('hany', 'Hany', 'هاني', 's3'),
  doctor('laila', 'Laila', 'ليلى', 's4'),
  doctor('sara', 'Sara', 'سارة', 's5'),
  doctor('tarek', 'Tarek', 'طارق', 's6'),
];

/** A month without appointments; `changes` by "doctor date". */
function month(date: string, changes: Record<string, Partial<DoctorDay>> = {}): Schedule {
  const { from, to } = monthRange(date);
  return {
    centerId: 'maadi',
    from,
    to,
    specialties: SPECIALTIES,
    doctors: DOCTORS,
    days: DOCTORS.flatMap(({ id }) =>
      datesBetween(from, to).map((day) => ({
        doctorId: id,
        date: day,
        state: 'WORKING' as const,
        periods: [],
        slotMinutes: 30,
        bookedCount: 0,
        freeCount: 6,
        ...changes[`${id} ${day}`],
      })),
    ),
  };
}

const booked = (counts: Record<string, number>, state: DoctorDay['state'] = 'WORKING') =>
  Object.fromEntries(
    Object.entries(counts).map(([id, bookedCount]) => [
      `${id} ${MONDAY}`,
      { bookedCount, state } as const,
    ]),
  );

describe('MonthView', () => {
  let root: HTMLElement;
  let store: ScheduleStore;
  let settle: () => Promise<unknown>;

  async function open(
    changes: Record<string, Partial<DoctorDay>> = {},
    {
      lang = 'en',
      groupBy = 'specialty',
      today = TODAY_DATE,
    }: { lang?: Language; groupBy?: GroupBy; today?: string } = {},
  ) {
    const api = new FakeSchedulerApi({ viewer: () => ({ roles: ['RECEPTIONIST'] }), delayMs: 0 });
    spyOn(api, 'schedule').and.callFake((_center, from) => of(month(from, changes)));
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
        { provide: TODAY, useValue: () => today },
      ],
    });
    TestBed.inject(LanguageService).use(lang, false);
    store = TestBed.inject(ScheduleStore);
    store.setView('month');
    store.setGroupBy(groupBy);
    const fixture = TestBed.createComponent(MonthView);
    root = fixture.nativeElement;
    settle = () => fixture.whenStable();
    await settle();
  }

  const all = (id: string, parent: ParentNode = root) => [
    ...parent.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
  ];
  const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const textsOf = (id: string, parent?: ParentNode) => all(id, parent).map(text);
  const day = (date: string) =>
    root.querySelector<HTMLButtonElement>(`button[data-date="${date}"]`)!;
  const lines = (date = MONDAY) => textsOf('day-line', day(date));

  // The first of the month, the empty cells before it (Saturday first), days and weeks.
  for (const [first, before, days, weeks] of [
    ['2026-08-01', 0, 31, 5],
    ['2026-03-01', 1, 31, 5],
    ['2026-06-01', 2, 30, 5],
    ['2026-09-01', 3, 30, 5],
    ['2026-04-01', 4, 30, 5],
    ['2026-01-01', 5, 31, 6],
    ['2026-05-01', 6, 31, 6],
    // February: four full weeks, 28 days over five weeks, a leap year.
    ['2025-02-01', 0, 28, 4],
    ['2026-02-01', 1, 28, 5],
    ['2028-02-01', 3, 29, 5],
  ] as const) {
    it(`${first.slice(0, 7)}: ${before} empty cells, then ${days} days in ${weeks} weeks`, async () => {
      await open({}, { today: first });
      const cells = all('month-cell');
      expect(all('month-week').length).toBe(weeks);
      expect(cells.length).toBe(weeks * 7);
      expect(cells.map(text).findIndex((content) => content !== '')).toBe(before);
      expect(cells.filter((cell) => cell.childElementCount === 0).length).toBe(weeks * 7 - days);
      expect(textsOf('day-number')).toEqual(Array.from({ length: days }, (_, i) => `${i + 1}`));
    });
  }

  it('the week starts on Saturday', async () => {
    await open();
    expect(textsOf('month-weekday')).toEqual(['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  });

  it('marks today only', async () => {
    await open();
    const current = all('month-day').filter((item) => item.getAttribute('aria-current') === 'date');
    expect(current.map((item) => item.dataset['date'])).toEqual([TODAY_DATE]);
    expect(all('day-number', current[0])[0].classList).toContain('bg-forest-700');
    store.move(1);
    await settle();
    expect(all('month-day').length).toBe(30);
    expect(root.querySelector('[aria-current]')).toBeNull();
  });

  it('by specialty: the counts of its doctors together, none with 0', async () => {
    await open(booked({ ziad: 2, mona: 3, hany: 1 }));
    expect(lines()).toEqual(['Specialty 1 5', 'Specialty 3 1']);
    expect(lines('2026-03-03')).toEqual([]);
    const [first, third] = all('day-line', day(MONDAY));
    expect(first.classList).toContain('border-specialty-1');
    expect(third.classList).toContain('border-specialty-3');
  });

  it('by doctor: a line each, by name, in the color of the specialty', async () => {
    await open(booked({ ziad: 2, mona: 3, adel: 1 }), { groupBy: 'doctor' });
    expect(lines()).toEqual(['Adel 1', 'Mona 3', 'Ziad 2']);
    expect(all('day-line', day(MONDAY))[0].classList).toContain('border-specialty-2');
    expect(all('day-line', day(MONDAY))[2].classList).toContain('border-specialty-1');
  });

  it('by day: the cells are the days, so a line per doctor', async () => {
    await open(booked({ ziad: 2, adel: 1 }), { groupBy: 'day' });
    expect(lines()).toEqual(['Ziad 2', 'Adel 1']);
  });

  it('both lists apply to the lines and the total', async () => {
    await open(booked({ ziad: 2, mona: 3, adel: 1, hany: 4 }));
    store.setSpecialties(['s1', 's2']);
    await settle();
    expect(lines()).toEqual(['Specialty 1 5', 'Specialty 2 1']);
    expect(textsOf('day-total', day(MONDAY))).toEqual(['6']);
    store.setDoctors(['mona', 'adel']);
    await settle();
    expect(lines()).toEqual(['Specialty 1 3', 'Specialty 2 1']);
    expect(textsOf('day-total', day(MONDAY))).toEqual(['4']);
    store.setGroupBy('doctor');
    await settle();
    expect(lines()).toEqual(['Adel 1', 'Mona 3']);
  });

  it('four lines are all written', async () => {
    await open(booked({ ziad: 1, adel: 1, hany: 1, laila: 1 }));
    expect(lines().length).toBe(4);
    expect(all('day-more').length).toBe(0);
  });

  it('more than four: the first four and the number of the others', async () => {
    await open(booked({ ziad: 1, adel: 1, hany: 1, laila: 1, sara: 2, tarek: 5 }));
    expect(lines()).toEqual(['Specialty 1 1', 'Specialty 2 1', 'Specialty 3 1', 'Specialty 4 1']);
    expect(textsOf('day-more')).toEqual(['+2 more en']);
    // The total counts them all.
    expect(textsOf('day-total', day(MONDAY))).toEqual(['11']);
  });

  describe('a closed day', () => {
    const CLOSED = Object.fromEntries(DOCTORS.map(({ id }) => [id, 0]));

    it('is grey and says so, without counts', async () => {
      await open(booked(CLOSED, 'CENTER_CLOSED'));
      expect(day(MONDAY).classList).toContain('bg-ink-100');
      expect(textsOf('day-label', day(MONDAY))[0]).toMatch(/\| closed \| 0 booked$/);
      expect(all('day-closed').length).toBe(1);
    });

    it('still shows the counts when it has appointments', async () => {
      await open(booked({ ...CLOSED, mona: 2 }, 'CENTER_CLOSED'));
      expect(textsOf('day-closed', day(MONDAY))).toEqual(['closed en']);
      expect(lines()).toEqual(['Specialty 1 2']);
      expect(textsOf('day-total', day(MONDAY))).toEqual(['2']);
      expect(textsOf('day-label', day(MONDAY))[0]).toMatch(
        /^Monday,? 2 March 2026 \| closed \| 2 booked$/,
      );
    });

    it('is not a day when the doctors are off or absent', async () => {
      await open({ ...booked(CLOSED, 'OFF'), [`ziad ${MONDAY}`]: { state: 'ABSENT' } });
      expect(all('day-closed').length).toBe(0);
    });
  });

  it('small screens get the total, wide ones the lines', async () => {
    await open(booked({ ziad: 2, adel: 1 }));
    expect(textsOf('day-total', day(MONDAY))).toEqual(['3']);
    expect(all('day-total', day(MONDAY))[0].classList).toContain('@3xl:hidden');
    const list = all('day-lines', day(MONDAY))[0].classList;
    expect(list).toContain('hidden');
    expect(list).toContain('@3xl:flex');
  });

  it('a day is a button labelled with its date and total', async () => {
    await open(booked({ ziad: 2, adel: 1 }));
    expect(textsOf('day-label', day(MONDAY))[0]).toMatch(/^Monday,? 2 March 2026 \| 3 booked$/);
  });

  it('shows no patient names', async () => {
    await open({
      [`ziad ${MONDAY}`]: {
        bookedCount: 1,
        appointments: [
          {
            id: 'a1',
            start: '09:00',
            end: '09:30',
            patientNameAr: 'عمر خالد',
            patientNameEn: 'Omar Khaled',
            status: 'BOOKED',
            needsRebooking: false,
          },
        ],
      },
    });
    expect(lines()).toEqual(['Specialty 1 1']);
    expect(root.innerHTML).not.toContain('Omar Khaled');
  });

  it('a day opens in the day view and keeps the selections', async () => {
    await open({}, { groupBy: 'doctor' });
    store.setDoctors(['ziad', 'adel']);
    await settle();
    day(MONDAY).click();
    expect(store.view()).toBe('day');
    expect(store.date()).toBe(MONDAY);
    expect(store.centerId()).toBe('maadi');
    expect(store.groupBy()).toBe('doctor');
    expect(store.selectedDoctorIds()).toEqual(['ziad', 'adel']);
  });

  for (const { lang, dir, weekday, number, specialty, name, label } of [
    {
      lang: 'ar',
      dir: 'rtl',
      weekday: 'السبت',
      number: '٢',
      specialty: 'تخصص 1 2',
      name: 'أحمد 2',
      label: 'الاثنين',
    },
    {
      lang: 'en',
      dir: 'ltr',
      weekday: 'Sat',
      number: '2',
      specialty: 'Specialty 1 2',
      name: 'Ziad 2',
      label: 'Monday',
    },
  ] as const) {
    it(`${lang}: ${dir}, names, dates and texts in the language`, async () => {
      await open(booked({ ziad: 2 }, 'CENTER_CLOSED'), { lang });
      expect(getComputedStyle(root).direction).toBe(dir);
      expect(textsOf('month-weekday')[0]).toBe(weekday);
      expect(textsOf('day-number', day(MONDAY))).toEqual([number]);
      expect(textsOf('day-closed', day(MONDAY))).toEqual([`closed ${lang}`]);
      expect(textsOf('day-label', day(MONDAY))[0]).toContain(label);
      expect(lines()).toEqual([specialty]);
      store.setGroupBy('doctor');
      await settle();
      expect(lines()).toEqual([name]);
    });
  }
});
