import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Observable, Subject, of } from 'rxjs';

import { FakeSchedulerApi } from '../../../testing/src/public-api';
import { TODAY } from '../configuration/closed-dates';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { AppointmentSearchResult } from '../data/scheduler.models';
import { SCHEDULER_ROUTES } from '../scheduler.routes';
import { preferencesKey } from './schedule-preferences';

const CENTERS: SchedulerCenter[] = [
  { id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' },
  { id: 'dokki', nameAr: 'الدقي', nameEn: 'Dokki' },
];

const texts = (lang: string) => ({
  scheduler: {
    schedule: {
      find: {
        action: `find ${lang}`,
        count: `found {{count}} ${lang}`,
        mobile: `ends {{digits}} ${lang}`,
        needsRebooking: `rebook ${lang}`,
      },
      dayView: { card: '{{patient}}', status: { BOOKED: `booked ${lang}` } },
    },
  },
});

describe('Find appointment', () => {
  const KEY = preferencesKey('find-user');
  let harness: RouterTestingHarness;
  let api: FakeSchedulerApi;
  let search: jasmine.Spy<SchedulerApi['searchAppointments']>;

  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(KEY);
  });

  async function open({
    lang = 'en' as Language,
    roles = ['RECEPTIONIST'],
    saved = {} as object,
  } = {}) {
    localStorage.setItem(KEY, JSON.stringify({ centerId: 'maadi', ...saved }));
    api = new FakeSchedulerApi({
      viewer: () => ({ roles, centerIds: CENTERS.map(({ id }) => id) }),
      delayMs: 0,
      today: '2026-03-01',
    });
    search = spyOn(api, 'searchAppointments').and.callThrough();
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
              { provide: SCHEDULER_USER_ID, useValue: () => 'find-user' },
              { provide: SCHEDULER_USER_ROLES, useValue: () => roles },
            ],
            children: SCHEDULER_ROUTES,
          },
        ]),
        { provide: TODAY, useValue: () => '2026-03-01' },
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
  const text = (id: string, root?: ParentNode) =>
    all(id, root)[0]?.textContent?.replace(/\s+/g, ' ').trim();
  const field = () => all('find-query')[0].querySelector('input')!;

  async function openDialog() {
    all('find-appointment')[0].click();
    await settle();
  }

  function type(value: string) {
    field().value = value;
    field().dispatchEvent(new Event('input'));
  }

  /** Types and waits for longer than the pause before a request. */
  async function find(value: string) {
    type(value);
    await settle(350);
  }

  async function choose(match: (result: HTMLElement) => boolean) {
    all('find-result').find(match)!.click();
    await settle();
  }

  const inCenter = (name: string) => (result: HTMLElement) => text('find-center', result) === name;
  const names = () => all('doctor-name').map((item) => item.textContent?.trim());
  const picked = () => all('center-picker')[0].querySelector('select')!.value;

  /** The highlighted appointment: it has the focus and is in sight. */
  function expectArrived(patient: string) {
    const marked = document.querySelectorAll<HTMLElement>('li[aria-current="true"]');
    expect(marked.length).toBe(1);
    expect(text('card-label', marked[0])).toBe(patient);
    expect(document.activeElement).toBe(marked[0]);
    expect(all('card', marked[0])[0].classList).toContain('ring-2');
  }

  it('is there for a receptionist only', async () => {
    await open();
    expect(text('find-appointment')).toBe('find en');
  });

  for (const role of ['DOCTOR', 'ORG_ADMIN']) {
    it(`is not there for ${role}`, async () => {
      await open({ roles: [role] });
      expect(all('schedule-grid').length).toBe(1);
      expect(all('find-appointment').length).toBe(0);
    });
  }

  it('starts in the search field', async () => {
    await open();
    await openDialog();
    expect(document.activeElement).toBe(field());
  });

  for (const { kind, typed, body, patient } of [
    {
      kind: 'mobile',
      typed: '٠١٩٠٠٠٠٠١٠٢',
      body: { mobile: '01900000102' },
      patient: 'Nour Sherif',
    },
    { kind: 'Arabic name', typed: 'نور', body: { nameAr: 'نور' }, patient: 'Nour Sherif' },
    { kind: 'English name', typed: 'omar', body: { nameEn: 'omar' }, patient: 'Omar Khaled' },
  ]) {
    it(`searches by ${kind}`, async () => {
      await open();
      await openDialog();
      await find(typed);
      expect(search).toHaveBeenCalledOnceWith(body);
      expect(all('find-result').length).toBeGreaterThan(0);
      for (const result of all('find-result')) {
        expect(text('find-patient', result)).toBe(patient);
      }
    });
  }

  it('too short: no request', async () => {
    await open();
    await openDialog();
    await find('Om');
    expect(search).not.toHaveBeenCalled();
    expect(all('find-loading').length + all('find-empty').length).toBe(0);
  });

  it('no result says so', async () => {
    await open();
    await openDialog();
    await find('Nobody');
    expect(all('find-empty').length).toBe(1);
    expect(text('find-status')).toBe('found 0 en');
  });

  it('a failed search can be tried again', async () => {
    await open();
    await openDialog();
    api.failNext('server');
    await find('Omar');
    expect(all('find-error').length).toBe(1);
    all('find-retry')[0].click();
    await settle();
    expect(all('find-error').length).toBe(0);
    expect(all('find-result').length).toBeGreaterThan(0);
  });

  it('another search, or closing, cancels the request before it', async () => {
    await open();
    const requests: { cancelled: boolean }[] = [];
    search.and.callFake(() => {
      const request = { cancelled: false };
      requests.push(request);
      return new Observable<AppointmentSearchResult[]>(() => () => (request.cancelled = true));
    });
    await openDialog();
    await find('Omar');
    expect(all('find-loading').length).toBe(1);
    await find('Nour');
    expect(requests.map(({ cancelled }) => cancelled)).toEqual([true, false]);
    all('dialog-close')[0].click();
    await settle();
    expect(requests[1].cancelled).toBeTrue();
  });

  it('typing on takes the earlier results away', async () => {
    await open();
    await openDialog();
    await find('Omar');
    search.and.returnValue(new Subject<AppointmentSearchResult[]>());
    type('Omar K');
    await harness.fixture.whenStable();
    expect(all('find-result').length).toBe(0);
    expect(all('find-loading').length).toBe(1);
  });

  it('closing clears the search', async () => {
    await open();
    await openDialog();
    await find('Omar');
    all('dialog-close')[0].click();
    await settle();
    await openDialog();
    expect(field().value).toBe('');
    expect(all('find-result').length).toBe(0);
  });

  it('jumps to an appointment in another center', async () => {
    await open();
    await openDialog();
    // Sara's second booking, on Tuesday; Laila has one today.
    await find('01900000102');
    await choose(inCenter('Dokki'));
    expect(all('find-query').length).toBe(0);
    expect(picked()).toBe('dokki');
    expect(all('day-view').length).toBe(1);
    expect(text('date-title')).toMatch(/^Tuesday,? 3 March 2026$/);
    expectArrived('Nour Sherif');
  });

  it('shows a doctor and a specialty that were filtered out, and nobody else', async () => {
    await open({ saved: { view: 'day', specialtyIds: ['cardiology'], doctorIds: ['sara'] } });
    expect(names()).toEqual(['Sara Nabil']);
    await openDialog();
    await find('Ziad');
    await choose(inCenter('Maadi'));
    expect(names()).toEqual(['Sara Nabil', 'Laila Hassan']);
    expectArrived('Ziad Mansour');
  });

  it('the day it is on may already be shown', async () => {
    await open({ saved: { view: 'day' } });
    await openDialog();
    await find('Omar');
    await choose(inCenter('Maadi'));
    expectArrived('Omar Khaled');
    // Moving on takes the highlight away.
    all('next')[0].click();
    await settle();
    expect(document.querySelectorAll('li[aria-current]').length).toBe(0);
  });

  it('after a failed load, Try again still goes to it', async () => {
    await open({ saved: { view: 'day' } });
    await openDialog();
    await find('Omar');
    api.failNext('server');
    await choose(inCenter('Dokki'));
    expect(all('load-error').length).toBe(1);
    all('retry')[0].click();
    await settle();
    expectArrived('Omar Khaled');
  });

  it('leaves nothing in the URL, the history or storage', async () => {
    await open();
    const before = history.length;
    await openDialog();
    await find('Nour');
    await find('01900000102');
    await choose(inCenter('Dokki'));
    expectArrived('Nour Sherif');
    expect(TestBed.inject(Router).url).toBe('/schedule');
    expect(history.length).toBe(before);
    const kept = [
      location.href,
      JSON.stringify(history.state),
      JSON.stringify({ ...localStorage }),
      JSON.stringify({ ...sessionStorage }),
    ].join();
    expect(kept).not.toMatch(/Nour|نور|01900000102/);
    expect(Object.keys(JSON.parse(localStorage.getItem(KEY)!)).sort()).toEqual([
      'centerId',
      'doctorIds',
      'groupBy',
      'specialtyIds',
      'view',
    ]);
  });

  for (const expected of [
    {
      lang: 'ar',
      dir: 'rtl',
      patient: 'مالك حاتم',
      doctor: 'هاني سمير',
      center: 'المعادي',
      date: /مارس/,
    },
    {
      lang: 'en',
      dir: 'ltr',
      patient: 'Malek Hatem',
      doctor: 'Hany Samir',
      center: 'Maadi',
      date: /March 2026/,
    },
  ] as const) {
    const { lang, dir } = expected;
    it(`${lang}: ${dir}, every part of a result in the language`, async () => {
      await open({ lang });
      await openDialog();
      // The booking on a day the doctor is absent.
      await find('01900000113');
      const [result] = all('find-result');
      expect(getComputedStyle(result).direction).toBe(dir);
      expect(text('find-patient', result)).toBe(expected.patient);
      expect(text('find-mobile', result)).toBe(`ends 113 ${lang}`);
      expect(text('find-date', result)).toMatch(expected.date);
      expect(text('find-time', result)).toContain('11:00');
      expect(text('find-doctor', result)).toBe(expected.doctor);
      expect(text('find-center', result)).toBe(expected.center);
      expect(text('find-state', result)).toBe(`booked ${lang}`);
      expect(text('find-rebooking', result)).toBe(`rebook ${lang}`);
      result.click();
      await settle();
      expectArrived(expected.patient);
    });
  }
});
