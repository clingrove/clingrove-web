import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import { FAKE_EMPTY_CENTER, FakeSchedulerApi } from '../../../testing/src/public-api';
import { TODAY } from '../configuration/closed-dates';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { SCHEDULER_ROUTES } from '../scheduler.routes';
import { SIDE_PANEL } from './schedule-layout';
import { preferencesKey } from './schedule-preferences';

const CENTERS: SchedulerCenter[] = [
  { id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' },
  { id: 'dokki', nameAr: 'الدقي', nameEn: 'Dokki' },
];

// The real texts belong to the app; its own spec checks them.
const texts = (lang: string) => ({
  common: { multiSelect: { count: `{{selected}}/{{total}} ${lang}` } },
  scheduler: {
    schedule: {
      specialties: { all: `all specialties ${lang}` },
      doctors: { all: `all doctors ${lang}` },
      lastUpdated: `last ${lang} {{time}}`,
      next: { week: `next week ${lang}`, month: `next month ${lang}` },
    },
  },
});

describe('SchedulePage', () => {
  const KEY = preferencesKey('page-user');
  let harness: RouterTestingHarness;
  let api: FakeSchedulerApi;

  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => localStorage.removeItem(KEY));

  async function open(lang: Language = 'en', centers = CENTERS, roles = ['ORG_ADMIN']) {
    api = new FakeSchedulerApi({
      viewer: () => ({ roles }),
      delayMs: 0,
      today: '2026-03-01',
    });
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
        provideRouter(SCHEDULER_ROUTES),
        { provide: SchedulerApi, useValue: api },
        { provide: SCHEDULER_CENTERS, useValue: of(centers) },
        { provide: SCHEDULER_USER_ID, useValue: () => 'page-user' },
        { provide: SCHEDULER_USER_ROLES, useValue: () => roles },
        { provide: TODAY, useValue: () => '2026-03-01' },
      ],
    });
    TestBed.inject(LanguageService).use(lang, false);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/schedule');
    await settle();
  }

  async function settle() {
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
  const one = (id: string, root?: ParentNode) => {
    const found = all(id, root)[0];
    if (!found) {
      throw new Error(`No ${id} on the page`);
    }
    return found;
  };
  const textsOf = (id: string) => all(id).map((element) => element.textContent?.trim());
  /** Intl puts thin spaces around the dash of a range. */
  const title = () => one('date-title').textContent?.trim().replace(/\s+/g, ' ');

  async function click(id: string, root?: ParentNode) {
    one(id, root).click();
    await settle();
  }

  async function choose(id: string, value: string) {
    const select = one(id).querySelector('select')!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await settle();
  }

  /** What the box of the doctors says: all of them, or how many of how many. */
  const filterText = () => one('doctor-filter-button').textContent?.trim();

  /** Opens the list of specialties and doctors, ticks or unticks in it (or all) and closes it. */
  async function tick(kind: 'specialty' | 'doctor' | 'all', ...ids: string[]) {
    one('doctor-filter-button').click();
    await settle();
    // The list is in the CDK overlay, outside the page.
    const panel = one('doctor-filter-panel', document);
    for (const id of kind === 'all' ? ['all'] : ids) {
      const selector = kind === 'all' ? '[data-testid="tree-all"]' : `[data-${kind}="${id}"]`;
      panel.querySelector<HTMLElement>(selector)!.click();
      await settle();
    }
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    await settle();
  }

  async function view(name: string) {
    one('view').querySelector<HTMLElement>(`input[value="${name}"]`)!.click();
    await settle();
  }

  it('asks for a center, then shows the week with every doctor by specialty', async () => {
    await open();
    expect(all('choose-center').length).toBe(1);
    expect(all('doctor-filter').length).toBe(0);
    await choose('center-picker', 'maadi');
    expect(title()).toMatch(/^28 February ?– ?6 March 2026$/);
    expect(filterText()).toBe('all doctors en');
    expect(textsOf('column-heading')).toEqual(['Cardiology', 'Pediatrics', 'Dermatology']);
    expect(textsOf('doctor-name')).toEqual([
      'Sara Nabil',
      'Hany Samir',
      'Karim Fouad',
      'Laila Hassan',
      'Mona Refaat',
      // Left the center, but has an appointment to rebook.
      'Tamer Zaki',
    ]);
  });

  it('the list of specialties and doctors chooses the doctors on the page', async () => {
    await open('en', [CENTERS[0]]);
    await tick('specialty', 'pediatrics', 'dermatology');
    // Of the six doctors of the center.
    expect(filterText()).toBe('2/6 en');
    expect(textsOf('doctor-name')).toEqual(['Sara Nabil', 'Hany Samir']);
    await tick('doctor', 'hany');
    expect(filterText()).toBe('1/6 en');
    expect(textsOf('doctor-name')).toEqual(['Sara Nabil']);
    // A half-ticked specialty ticks all its doctors; all of them ticks every specialty.
    await tick('specialty', 'cardiology');
    expect(textsOf('doctor-name')).toEqual(['Sara Nabil', 'Hany Samir']);
    await tick('all');
    expect(filterText()).toBe('all doctors en');
    expect(all('doctor-name').length).toBe(6);
  });

  // The panel beside the calendar is one of two layouts: see schedule-layout.ts.
  (SIDE_PANEL ? it : xit)(
    'the panel ticks the same choices: a specialty with its doctors, or one doctor',
    async () => {
      await open('en', [CENTERS[0]]);
      const box = (kind: 'specialty' | 'doctor', id: string) =>
        page().querySelector<HTMLInputElement>(`[data-${kind}="${id}"]`);
      const press = async (input: HTMLElement | null) => {
        input!.click();
        await settle();
      };
      await press(box('specialty', 'pediatrics'));
      await press(box('specialty', 'dermatology'));
      expect(filterText()).toBe('2/6 en');
      expect(textsOf('doctor-name')).toEqual(['Sara Nabil', 'Hany Samir']);
      // The doctors of an unticked specialty are not listed.
      expect(box('doctor', 'karim')).toBeNull();
      await press(box('doctor', 'hany'));
      expect(textsOf('doctor-name')).toEqual(['Sara Nabil']);
      expect(filterText()).toBe('1/6 en');
      expect(box('specialty', 'cardiology')!.indeterminate).toBeTrue();
      // A half-ticked specialty ticks all its doctors.
      await press(box('specialty', 'cardiology'));
      expect(textsOf('doctor-name')).toEqual(['Sara Nabil', 'Hany Samir']);
      await press(one('tree-all'));
      expect(filterText()).toBe('all doctors en');
      expect(all('doctor-name').length).toBe(6);
      await press(one('tree-all'));
      expect(all('nothing-selected').length).toBe(1);
    },
  );

  (SIDE_PANEL ? xit : it)(
    'the dates open a month; a picked date is shown in the same view',
    async () => {
      await open('en', [CENTERS[0]]);
      expect(document.querySelector('[data-testid="date-popover"]')).toBeNull();
      await click('date-picker');
      const month = one('date-popover', document);
      expect(one('date-picker').getAttribute('aria-expanded')).toBe('true');
      month.querySelector<HTMLElement>('[data-day="2026-03-17"]')!.click();
      await settle();
      expect(title()).toMatch(/^14 ?– ?20 March 2026$/);
      expect(document.querySelector('[data-testid="date-popover"]')).toBeNull();
      expect(one('date-picker').getAttribute('aria-expanded')).toBe('false');
    },
  );

  it('nothing selected shows a message instead of the calendar', async () => {
    await open('en', [CENTERS[0]]);
    await tick('all');
    expect(all('nothing-selected').length).toBe(1);
    expect(all('week-view').length).toBe(0);
    await tick('specialty', 'cardiology');
    expect(all('nothing-selected').length).toBe(0);
    // Its last doctor unticked: nobody again.
    await tick('doctor', 'sara', 'hany');
    expect(all('nothing-selected').length).toBe(1);
  });

  it('switches the grouping and the view', async () => {
    await open('en', [CENTERS[0]]);
    await choose('group-by', 'day');
    // The rows are the days.
    expect(all('column-heading').length).toBe(0);
    expect(all('week-row')[0].dataset['date']).toBe('2026-02-28');
    await view('month');
    expect(all('week-view').length).toBe(0);
    expect(all('month-view').length).toBe(1);
    await view('day');
    expect(all('month-view').length).toBe(0);
    expect(textsOf('column-heading')).toEqual([jasmine.stringMatching(/^Sunday,? 1 March 2026$/)]);
    await choose('group-by', 'doctor');
    expect(all('column-heading').length).toBe(0);
    expect(all('doctor-header').length).toBe(6);
  });

  it('a cell of the week opens its day; center, grouping and lists stay', async () => {
    await open('en', [CENTERS[0]]);
    await choose('group-by', 'doctor');
    await tick('specialty', 'pediatrics', 'dermatology');
    await tick('doctor', 'hany');
    await click('week-cell-day', page().querySelector('[data-date="2026-03-03"]')!);
    expect(title()).toMatch(/^Tuesday,? 3 March 2026$/);
    expect(all('day-view').length).toBe(1);
    expect(textsOf('doctor-name')).toEqual(['Sara Nabil']);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
      centerId: 'maadi',
      view: 'day',
      groupBy: 'doctor',
      specialtyIds: ['cardiology'],
      doctorIds: ['sara'],
    });
  });

  it('previous, today and next move by the view', async () => {
    await open('en', [CENTERS[0]]);
    expect(one('next').getAttribute('aria-label')).toBe('next week en');
    await click('next');
    expect(title()).toMatch(/^7 ?– ?13 March 2026$/);
    await view('month');
    expect(one('next').getAttribute('aria-label')).toBe('next month en');
    expect(title()).toBe('March 2026');
    await click('next');
    expect(title()).toBe('April 2026');
    await click('today');
    await click('previous');
    expect(title()).toBe('February 2026');
  });

  it('a failed load can be tried again', async () => {
    await open();
    api.failNext('server');
    await choose('center-picker', 'maadi');
    expect(all('load-error').length).toBe(1);
    expect(all('week-view').length).toBe(0);
    await click('retry');
    expect(all('load-error').length).toBe(0);
    expect(all('week-view').length).toBe(1);
  });

  it('shows that it is loading', async () => {
    await open();
    const select = one('center-picker').querySelector('select')!;
    select.value = 'maadi';
    select.dispatchEvent(new Event('change'));
    harness.fixture.detectChanges();
    expect(all('loading').length).toBe(1);
    expect(one('loading').tagName).toBe('CLG-SCHEDULE-SKELETON');
    await settle();
    expect(all('loading').length).toBe(0);
  });

  describe('center without hours', () => {
    const EMPTY = [{ id: FAKE_EMPTY_CENTER, nameAr: 'فارغ', nameEn: 'Empty' }];

    it('says so instead of the calendar, with a link for an org admin', async () => {
      await open('en', EMPTY);
      for (const name of ['week', 'day', 'month']) {
        await view(name);
        expect(all('center-without-hours').length).toBe(1);
        expect(all(`${name}-view`).length).toBe(0);
      }
      expect(one('open-configuration').getAttribute('href')).toBe('/configuration');
    });

    for (const role of ['RECEPTIONIST', 'DOCTOR']) {
      it(`${role}: no link`, async () => {
        await open('en', EMPTY, [role]);
        expect(all('center-without-hours').length).toBe(1);
        expect(all('open-configuration').length).toBe(0);
      });
    }
  });

  /** Coming back to the tab refreshes at once. */
  async function refresh() {
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
  }

  it('a refresh keeps the scroll, the focus and an open list', async () => {
    await open('en', [CENTERS[0]]);
    const grid = one('schedule-grid');
    grid.style.height = '200px';
    grid.style.width = '300px';
    grid.style.overflow = 'auto';
    grid.scrollTo(40, 60);
    const scroll = [grid.scrollLeft, grid.scrollTop];
    const cell = all('week-cell-day')[3];
    cell.focus({ preventScroll: true });
    const read = spyOn(api as SchedulerApi, 'schedule').and.callThrough();
    await refresh();
    expect(read).toHaveBeenCalledOnceWith('maadi', '2026-02-28', '2026-03-06', { refresh: true });
    expect(all('week-cell-day')[3]).toBe(cell);
    expect(document.activeElement).toBe(cell);
    expect(one('schedule-grid')).toBe(grid);
    expect([grid.scrollLeft, grid.scrollTop]).toEqual(scroll);

    one('doctor-filter-button').click();
    await settle();
    const option = one('tree-doctor', document);
    option.focus();
    await refresh();
    expect(read).toHaveBeenCalledTimes(2);
    expect(one('tree-doctor', document)).toBe(option);
    expect(document.activeElement).toBe(option);
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    await settle();
  });

  it('a failed refresh keeps the calendar and shows the time of its data', async () => {
    await open('en', [CENTERS[0]]);
    expect(one('last-updated').textContent?.trim()).toBe('');
    api.failNext('network');
    await refresh();
    expect(all('load-error').length).toBe(0);
    expect(all('week-view').length).toBe(1);
    expect(one('last-updated').textContent?.trim()).toMatch(/^last en \d\d:\d\d$/);
    await refresh();
    expect(one('last-updated').textContent?.trim()).toBe('');
  });

  it('the focus goes to a day opened from the week', async () => {
    await open('en', [CENTERS[0]]);
    one('week-cell-day').focus();
    await click('week-cell-day');
    expect(document.activeElement).toBe(one('schedule-grid'));
  });

  it('no centers: says so', async () => {
    await open('en', []);
    expect(all('no-centers').length).toBe(1);
  });

  it('stores no names', async () => {
    await open('en', [CENTERS[0]]);
    await tick('doctor', 'sara');
    const stored = localStorage.getItem(KEY)!;
    expect(Object.keys(JSON.parse(stored)).sort()).toEqual([
      'centerId',
      'doctorIds',
      'groupBy',
      'specialtyIds',
      'view',
    ]);
    expect(stored).not.toMatch(/Hany Samir|هاني|Maadi|Cardiology/);
  });

  for (const { lang, dir, center, specialty, doctor, month, day } of [
    {
      lang: 'ar',
      dir: 'rtl',
      center: 'المعادي',
      specialty: 'أمراض القلب',
      doctor: 'سارة نبيل',
      month: 'مارس',
      day: 'الأحد',
    },
    {
      lang: 'en',
      dir: 'ltr',
      center: 'Maadi',
      specialty: 'Cardiology',
      doctor: 'Sara Nabil',
      month: 'March',
      day: 'Sunday',
    },
  ] as const) {
    it(`${lang}: ${dir}, names, dates and texts in the language`, async () => {
      await open(lang, [CENTERS[0]]);
      expect(getComputedStyle(page()).direction).toBe(dir);
      expect(one('center-picker').textContent).toContain(center);
      expect(textsOf('column-heading')[0]).toBe(specialty);
      expect(textsOf('doctor-name')[0]).toBe(doctor);
      expect(filterText()).toBe(`all doctors ${lang}`);
      expect(title()).toContain(month);
      await view('day');
      expect(title()).toContain(day);
      // The arrows point the way of reading.
      const arrow = getComputedStyle(one('next').querySelector('svg')!);
      expect(one('next').querySelector('svg')?.classList).toContain('rtl:-scale-x-100');
      expect(arrow.direction).toBe(dir);
    });
  }

  it('a change of language changes the names and the dates', async () => {
    await open('ar', [CENTERS[0]]);
    TestBed.inject(LanguageService).use('en', false);
    await settle();
    expect(textsOf('doctor-name')[0]).toBe('Sara Nabil');
    expect(title()).toContain('March 2026');
  });
});
