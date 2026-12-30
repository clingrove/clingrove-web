import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import { FakeSchedulerApi } from '../../../testing/src/public-api';
import { TODAY } from '../configuration/closed-dates';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { SCHEDULER_ROUTES } from '../scheduler.routes';
import { ScheduleAccess } from './schedule-access';
import { preferencesKey } from './schedule-preferences';
import { ScheduleView } from './schedule-range';

/** A Sunday, on which sara, karim and laila have appointments. */
const DATE = '2026-03-01';
/** With tamer, who left but has an appointment to rebook. */
const EVERYONE = ['sara', 'hany', 'karim', 'laila', 'mona', 'tamer'];
const CENTERS: SchedulerCenter[] = [
  { id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' },
  { id: 'dokki', nameAr: 'الدقي', nameEn: 'Dokki' },
];
/** Every patient of the fake data. */
const NAMES = /Omar|Nour|Yasmine|Ziad|Farida|Malek|Jana/;

const TEXTS = {
  scheduler: {
    schedule: {
      dayView: { card: '{{patient}}' },
      weekView: { booked: '{{count}}' },
    },
  },
};

interface RoleCase {
  name: string;
  roles: string[];
  /** Group by and both list boxes. */
  lists: boolean;
  doctors: string[];
  /** Doctors whose patients are named, of those with appointments on DATE. */
  named: string[];
  /** Doctors whose appointments are only booked times. */
  busy: string[];
  /** Lines of DATE in the month: specialties, or the one doctor. */
  month: string[];
}

const CASES: RoleCase[] = [
  {
    name: 'receptionist',
    roles: ['RECEPTIONIST'],
    lists: true,
    doctors: EVERYONE,
    named: ['sara', 'karim', 'laila'],
    busy: [],
    month: ['cardiology 1', 'pediatrics 8'],
  },
  {
    name: 'doctor',
    roles: ['DOCTOR'],
    lists: false,
    doctors: ['sara'],
    named: ['sara'],
    busy: [],
    month: ['sara 1'],
  },
  {
    name: 'org admin',
    roles: ['ORG_ADMIN'],
    lists: true,
    doctors: EVERYONE,
    named: [],
    busy: ['sara', 'karim', 'laila'],
    month: ['cardiology 1', 'pediatrics 8'],
  },
  {
    name: 'org admin and doctor',
    roles: ['ORG_ADMIN', 'DOCTOR'],
    lists: true,
    doctors: EVERYONE,
    named: ['sara'],
    busy: ['karim', 'laila'],
    month: ['cardiology 1', 'pediatrics 8'],
  },
];

describe('schedule page by role', () => {
  const KEY = preferencesKey('role-user');
  let harness: RouterTestingHarness;

  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => localStorage.removeItem(KEY));

  async function open(
    roles: string[],
    { centers = [CENTERS[0]], saved = {} }: { centers?: SchedulerCenter[]; saved?: object } = {},
  ) {
    localStorage.setItem(KEY, JSON.stringify({ centerId: 'maadi', ...saved }));
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: TEXTS, en: TEXTS },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter(SCHEDULER_ROUTES),
        {
          provide: SchedulerApi,
          useValue: new FakeSchedulerApi({ viewer: () => ({ roles }), delayMs: 0, today: DATE }),
        },
        { provide: SCHEDULER_CENTERS, useValue: of(centers) },
        { provide: SCHEDULER_USER_ID, useValue: () => 'role-user' },
        { provide: SCHEDULER_USER_ROLES, useValue: () => roles },
        { provide: TODAY, useValue: () => DATE },
      ],
    });
    TestBed.inject(LanguageService).use('en', false);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/schedule');
    for (let i = 0; i < 2; i++) {
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await harness.fixture.whenStable();
  }

  const page = () => harness.routeNativeElement as HTMLElement;
  const all = (id: string, root: ParentNode = page()) => [
    ...root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
  ];
  const idsOf = (items: HTMLElement[]) => items.map((item) => item.dataset['id']!);
  /** The IDs of the columns or cells that hold such an element. */
  const holding = (id: string, items: HTMLElement[]) =>
    idsOf(items.filter((item) => all(id, item).length > 0));
  const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();

  const checks: Record<ScheduleView, (expected: RoleCase) => void> = {
    day: ({ doctors, named, busy }) => {
      const columns = all('day-column');
      expect(idsOf(columns)).toEqual(doctors);
      expect(holding('appointment', columns)).toEqual(named);
      expect(holding('busy', columns)).toEqual(busy);
      for (const column of columns.filter((item) => !named.includes(item.dataset['id']!))) {
        expect(text(column)).not.toMatch(NAMES);
      }
    },
    week: ({ doctors, named, busy }) => {
      const cells = all('week-cell', page().querySelector(`[data-date="${DATE}"]`)!);
      expect(idsOf(cells)).toEqual(doctors);
      expect(holding('cell-appointment', cells)).toEqual(named);
      const counts = cells
        .filter((cell) => [...named, ...busy].includes(cell.dataset['id']!))
        .map((cell) => text(all('cell-booked', cell)[0]));
      expect(counts).toEqual(doctors.length === 1 ? ['1'] : ['1', '2', '6']);
      for (const cell of cells.filter((item) => !named.includes(item.dataset['id']!))) {
        expect(text(cell)).not.toMatch(NAMES);
      }
    },
    month: ({ month }) => {
      const lines = all('day-line', page().querySelector(`[data-date="${DATE}"]`)!);
      expect(lines.map((line) => `${line.dataset['id']} ${text(line).split(' ').pop()}`)).toEqual(
        month,
      );
      expect(text(page())).not.toMatch(NAMES);
    },
  };

  for (const expected of CASES) {
    for (const view of ['day', 'week', 'month'] as const) {
      it(`${expected.name}, ${view}`, async () => {
        await open(expected.roles, { saved: { view } });
        expect(all(`${view}-view`).length).toBe(1);
        const lists = ['group-by', 'doctor-filter'].map((id) => all(id).length);
        expect(lists).toEqual(expected.lists ? [1, 1] : [0, 0]);
        checks[view](expected);
      });
    }
  }

  it('a doctor picks a center only when there is more than one', async () => {
    await open(['DOCTOR']);
    expect(all('center-picker').length).toBe(0);
    expect(all('week-view').length).toBe(1);
  });

  it('a doctor of two centers has the center picker and nothing else to choose', async () => {
    await open(['DOCTOR'], { centers: CENTERS });
    expect(all('center-picker').length).toBe(1);
    expect(all('group-by').length).toBe(0);
  });

  for (const view of ['day', 'week', 'month'] as const) {
    it(`${view}: what was saved with another role does not count for a doctor`, async () => {
      const saved = { view, groupBy: 'specialty', specialtyIds: ['pediatrics'], doctorIds: [] };
      await open(['DOCTOR'], { saved });
      expect(all('nothing-selected').length).toBe(0);
      expect(all('column-heading').length).toBe(0);
      const lists = ['group-by', 'doctor-filter'].map((id) => all(id).length);
      expect(lists).toEqual([0, 0]);
      checks[view](CASES[1]);
    });
  }
});

describe('ScheduleAccess.booksSlot', () => {
  afterEach(() => TestBed.resetTestingModule());

  function access(roles: string[]): ScheduleAccess {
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

  it('a receptionist books today until the slot ends, and any later day', () => {
    const desk = access(['RECEPTIONIST']);
    // 10:00 to 10:30, at 10:05, 10:29 and 10:30.
    expect(desk.booksSlot(DATE, 630, 605)).toBeTrue();
    expect(desk.booksSlot(DATE, 630, 629)).toBeTrue();
    expect(desk.booksSlot(DATE, 630, 630)).toBeFalse();
    expect(desk.booksSlot('2026-03-02', 630, 1000)).toBeTrue();
    expect(desk.booksSlot('2026-02-28', 630, 0)).toBeFalse();
  });

  for (const roles of [['DOCTOR'], ['ORG_ADMIN'], ['ORG_ADMIN', 'DOCTOR'], []]) {
    it(`[${roles}] books nothing`, () => {
      expect(access(roles).booksSlot('2026-03-02', 630, 0)).toBeFalse();
    });
  }

  it('a receptionist with another role still books', () => {
    expect(access(['ORG_ADMIN', 'RECEPTIONIST']).booksSlot(DATE, 630, 0)).toBeTrue();
  });
});
