import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { ToastService } from '@clingrove/ui';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import { FakeSchedulerApi } from '../../../testing/src/public-api';
import { TODAY } from '../configuration/closed-dates';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { SCHEDULER_ROUTES } from '../scheduler.routes';
import { preferencesKey } from './schedule-preferences';

/** A Sunday. On Monday hany is absent and tamer, who left, has an appointment. */
const DATE = '2026-03-01';
const CENTERS = [{ id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' }];
const NAMES = /Omar|Nour|Yasmine|Ziad|Farida|Malek|Jana/;

const texts = (lang: string) => {
  const change = (action: string) => ({
    action: `${action} ${lang}`,
    title: `${action}? ${lang}`,
    message: '{{doctor}} | {{date}} | {{center}} | {{count}}',
  });
  return {
    scheduler: {
      schedule: {
        absence: { menu: '{{doctor}} menu', mark: change('mark'), remove: change('remove') },
        rebooking: {
          badge: `rebook ${lang}`,
          status: '{{status}} + rebook',
          count: `{{count}} to rebook ${lang}`,
          reason: { ABSENT: `is absent ${lang}`, INACTIVE: `has left ${lang}` },
        },
        dayView: {
          card: '{{patient}}, {{status}}',
          status: { BOOKED: `booked ${lang}`, ARRIVED: `arrived ${lang}` },
          grey: { ABSENT: `absent ${lang}`, INACTIVE: `left ${lang}` },
        },
        weekView: { cell: { grey: '{{reason}}' } },
      },
    },
  };
};

describe('Absence and rebooking', () => {
  const KEY = preferencesKey('absence-user');
  let harness: RouterTestingHarness;
  let api: FakeSchedulerApi;

  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(KEY);
  });

  async function open({
    lang = 'en' as Language,
    roles = ['RECEPTIONIST'],
    view = 'day',
    saved = {} as object,
  } = {}) {
    localStorage.setItem(KEY, JSON.stringify({ centerId: 'maadi', view, ...saved }));
    api = new FakeSchedulerApi({
      viewer: () => ({ roles, centerIds: ['maadi'] }),
      delayMs: 0,
      today: DATE,
    });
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
              { provide: SCHEDULER_USER_ID, useValue: () => 'absence-user' },
              { provide: SCHEDULER_USER_ROLES, useValue: () => roles },
            ],
            children: SCHEDULER_ROUTES,
          },
        ]),
        { provide: TODAY, useValue: () => DATE },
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

  // Menus and dialogs are in the CDK overlay, outside the page.
  const all = (id: string, root: ParentNode = document) => [
    ...root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
  ];
  const text = (id: string, root?: ParentNode) =>
    all(id, root)[0]?.textContent?.replace(/\s+/g, ' ').trim();
  const part = (id: string, doctor: string) =>
    all(id).find((item) => item.dataset['id'] === doctor)!;
  const column = (doctor: string) => part('day-column', doctor);
  const header = (doctor: string) => part('doctor-header', doctor);

  async function click(id: string, root?: ParentNode) {
    all(id, root)[0].click();
    await settle();
  }

  /** Opens the doctor's menu, presses its only item and answers the question. */
  async function change(doctor: string, action: 'mark' | 'remove', answer = 'confirm-ok') {
    await click('doctor-menu', header(doctor));
    await click(`${action}-absence`);
    const message = text('confirm-message');
    await click(answer);
    return message;
  }

  it('marks a doctor absent: the appointments stay, marked, and the counter follows', async () => {
    await open();
    expect(text('rebooking-list')).toBe('2 to rebook en');
    // One of karim's two patients has arrived: only the other needs rebooking.
    expect(await change('karim', 'mark')).toMatch(
      /^Karim Fouad \| Sunday,? 1 March 2026 \| Maadi \| 1$/,
    );
    expect(text('grey', column('karim'))).toBe('absent en');
    expect(all('free', column('karim')).length).toBe(0);
    expect(all('appointment', column('karim')).length).toBe(2);
    const badges = all('rebooking-badge', column('karim'));
    expect(badges.map((badge) => badge.textContent?.trim())).toEqual(['rebook en']);
    expect(badges[0].querySelector('svg')).not.toBeNull();
    expect(all('card-label', column('karim')).map((item) => item.textContent)).toEqual([
      'Farida Essam, arrived en',
      'Malek Hatem, booked en + rebook',
    ]);
    expect(text('rebooking-list')).toBe('3 to rebook en');
  });

  it('removes an absence', async () => {
    await open();
    await click('next');
    expect(text('grey', column('hany'))).toBe('absent en');
    expect(await change('hany', 'remove')).toContain('Hany Samir | Monday');
    expect(all('rebooking-badge', column('hany')).length).toBe(0);
    expect(all('free', column('hany')).length).toBeGreaterThan(0);
    expect(text('rebooking-list')).toBe('1 to rebook en');
  });

  it('nothing is saved when the question is cancelled', async () => {
    await open();
    const add = spyOn(api, 'addAbsence').and.callThrough();
    await change('sara', 'mark', 'confirm-cancel');
    expect(add).not.toHaveBeenCalled();
    expect(all('free', column('sara')).length).toBeGreaterThan(0);
  });

  it('a failed save says so and changes nothing', async () => {
    await open();
    const error = spyOn(TestBed.inject(ToastService), 'error');
    await click('doctor-menu', header('sara'));
    await click('mark-absence');
    api.failNext('server');
    await click('confirm-ok');
    expect(error).toHaveBeenCalledTimes(1);
    expect(all('free', column('sara')).length).toBeGreaterThan(0);
  });

  it('an absence someone else removed: the day is read again', async () => {
    await open();
    await click('next');
    await click('doctor-menu', header('hany'));
    await click('remove-absence');
    const [absence] = [{ doctorId: 'hany', centerId: 'maadi', date: '2026-03-02' }];
    await new Promise((resolve) =>
      api.removeAbsence(absence).subscribe({ complete: () => resolve(0) }),
    );
    await click('confirm-ok');
    expect(all('free', column('hany')).length).toBeGreaterThan(0);
  });

  it('a past date has no menu', async () => {
    await open();
    expect(all('doctor-menu').length).toBeGreaterThan(0);
    // Saturday, on which doctors work too.
    await click('previous');
    expect(all('free').length).toBeGreaterThan(0);
    expect(all('doctor-menu').length).toBe(0);
  });

  it('org admin: changes absences and sees the count, no list and no names', async () => {
    await open({ roles: ['ORG_ADMIN'] });
    expect(text('rebooking-count')).toBe('2 to rebook en');
    expect(all('rebooking-list').length).toBe(0);
    await change('sara', 'mark');
    expect(text('grey', column('sara'))).toBe('absent en');
    expect(all('busy', column('sara')).length).toBe(1);
    expect(text('rebooking-count')).toBe('3 to rebook en');
    expect(document.body.textContent).not.toMatch(NAMES);
  });

  it('a doctor sees their absence, but cannot change it and has no counter', async () => {
    await open({ roles: ['DOCTOR'] });
    expect(column('sara')).toBeDefined();
    for (const id of ['doctor-menu', 'rebooking-count', 'rebooking-list']) {
      expect(all(id).length).withContext(id).toBe(0);
    }
  });

  it('a doctor who left keeps a column and a place in the list box', async () => {
    await open();
    await click('next');
    expect(text('doctor-hours', header('tamer'))).toBe('left en');
    expect(text('grey', column('tamer'))).toBe('left en');
    expect(all('free', column('tamer')).length).toBe(0);
    expect(all('appointment', column('tamer')).length).toBe(1);
    expect(all('rebooking-badge', column('tamer')).length).toBe(1);
    expect(all('doctor-menu', header('tamer')).length).toBe(0);
    await click('multi-select-button', all('doctor-list')[0]);
    const listed = all('multi-select-option').map((option) => option.dataset['value']);
    expect(listed).toContain('tamer');
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    await settle();
  });

  it('the week marks the same appointments', async () => {
    await open({ view: 'week' });
    const cells = all('week-cell').filter((cell) => all('cell-rebooking', cell).length > 0);
    expect(cells.map((cell) => [cell.dataset['id'], text('cell-reason', cell)])).toEqual([
      ['hany', 'absent en'],
      ['tamer', 'left en'],
    ]);
  });

  it('the counter opens a list that jumps to the day', async () => {
    await open({ view: 'week', saved: { specialtyIds: ['cardiology'], doctorIds: ['sara'] } });
    await click('rebooking-list');
    expect(all('rebooking-item').length).toBe(2);
    const jana = all('rebooking-item')[1];
    expect(text('rebooking-patient', jana)).toBe('Jana Wael');
    expect(text('rebooking-date', jana)).toMatch(/^Monday,? 2 March 2026$/);
    expect(text('rebooking-time', jana)).toContain('18:00');
    expect(text('rebooking-doctor', jana)).toBe('Tamer Zaki');
    expect(text('rebooking-reason', jana)).toBe('has left en');
    jana.click();
    await settle();
    expect(all('rebooking-item').length).toBe(0);
    expect(text('date-title')).toMatch(/^Monday,? 2 March 2026$/);
    const marked = document.querySelector<HTMLElement>('li[aria-current="true"]')!;
    expect(document.activeElement).toBe(marked);
    expect(text('card-label', marked)).toContain('Jana Wael');
    expect(localStorage.getItem(KEY)).not.toMatch(NAMES);
  });

  it('nothing to rebook: the count without a list', async () => {
    await open();
    spyOn(api, 'rebooking').and.returnValue(of({ count: 0, appointments: [] }));
    await change('sara', 'mark');
    expect(text('rebooking-count')).toBe('0 to rebook en');
    expect(all('rebooking-list').length).toBe(0);
  });

  for (const { lang, dir, doctor, center, patient, date } of [
    {
      lang: 'ar',
      dir: 'rtl',
      doctor: 'هاني سمير',
      center: 'المعادي',
      patient: 'مالك حاتم',
      date: /مارس/,
    },
    {
      lang: 'en',
      dir: 'ltr',
      doctor: 'Hany Samir',
      center: 'Maadi',
      patient: 'Malek Hatem',
      date: /March/,
    },
  ] as const) {
    it(`${lang}: ${dir}, menu, question, badge and list in the language`, async () => {
      await open({ lang });
      await click('rebooking-list');
      const [item] = all('rebooking-item');
      expect(getComputedStyle(item).direction).toBe(dir);
      expect(text('rebooking-patient', item)).toBe(patient);
      expect(text('rebooking-doctor', item)).toBe(doctor);
      expect(text('rebooking-date', item)).toMatch(date);
      expect(text('rebooking-reason', item)).toBe(`is absent ${lang}`);
      item.click();
      await settle();
      expect(text('rebooking-badge', column('hany'))).toBe(`rebook ${lang}`);
      const menu = all('doctor-menu', header('hany'))[0];
      expect(menu.getAttribute('aria-label')).toBe(`${doctor} menu`);
      menu.click();
      await settle();
      expect(getComputedStyle(all('remove-absence')[0]).direction).toBe(dir);
      expect(text('remove-absence')).toBe(`remove ${lang}`);
      await click('remove-absence');
      expect(text('confirm-message')).toContain(`${doctor} | `);
      expect(text('confirm-message')).toContain(` | ${center} | 1`);
      expect(text('confirm-message')).toMatch(date);
      await click('confirm-cancel');
    });
  }
});
