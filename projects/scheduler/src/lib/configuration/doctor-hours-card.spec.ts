import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { firstValueFrom, of } from 'rxjs';

import { FAKE_EMPTY_CENTER, FakeSchedulerApi } from '../../../testing/src/public-api';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS } from '../data/scheduler-centers';
import { DoctorHours, Period, WeekPeriods } from '../data/scheduler.models';
import { SCHEDULER_ROUTES } from '../scheduler.routes';

const MORNING: Period = { from: '10:00', to: '14:00' };
const EVENING: Period = { from: '18:00', to: '21:00' };
const SATURDAY = 0;
const SUNDAY = 1;
const MONDAY = 2;
const FRIDAY = 6;

/** Two shifts with a break, closed on Friday. */
const SPLIT_WEEK: WeekPeriods = [
  ...Array.from({ length: 6 }, () => [
    { from: '09:00', to: '14:00' },
    { from: '17:00', to: '22:00' },
  ]),
  [],
];

const range = ({ from, to }: Period) => `\u{2066}${from}\u{2060}–\u{2060}${to}\u{2069}`;

// The real texts belong to the app; its own spec checks them.
const texts = (lang: string) => ({
  scheduler: {
    configuration: {
      slots: { default: `default ${lang} {{minutes}}` },
      doctor: { title: `doctor ${lang}`, withoutHours: `{{name}} not set ${lang}` },
      errors: {
        outsideCenter: `outside ${lang} {{hours}}`,
        acrossBreak: `break ${lang} {{hours}}`,
        otherCenter: `other ${lang} {{center}} {{period}}`,
      },
      hasAppointments: `affected ${lang} {{count}}`,
    },
  },
});

describe('DoctorHoursCard', () => {
  let harness: RouterTestingHarness;
  let api: FakeSchedulerApi;
  let save: jasmine.Spy<SchedulerApi['saveDoctorHours']>;

  interface Options {
    lang?: Language;
    centerDays?: WeekPeriods;
    /** The doctor's hours in the second center. */
    elsewhere?: { doctorId: string; days: WeekPeriods };
  }

  /** Opens the page on a center and, when given, a doctor. */
  async function open(
    doctorId?: string,
    { lang = 'en', centerDays, elsewhere }: Options = {},
    centerId = 'full',
  ) {
    api = new FakeSchedulerApi({
      viewer: () => ({ roles: ['ORG_ADMIN'] }),
      delayMs: 0,
      today: '2026-03-01',
    });
    if (centerDays) {
      const config = { centerId, defaultSlotMinutes: 30, days: centerDays, version: 1 };
      spyOn(api, 'centerConfig').and.returnValue(of(config));
    }
    if (elsewhere) {
      await firstValueFrom(
        api.saveDoctorHours({
          ...elsewhere,
          centerId: FAKE_EMPTY_CENTER,
          slotMinutes: null,
          version: 0,
        }),
      );
    }
    save = spyOn(api, 'saveDoctorHours').and.callThrough();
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
        provideRouter([...SCHEDULER_ROUTES, { path: 'away', children: [] }]),
        { provide: SchedulerApi, useValue: api },
        {
          provide: SCHEDULER_CENTERS,
          useValue: of([
            { id: 'full', nameAr: 'المعادي', nameEn: 'Maadi' },
            { id: FAKE_EMPTY_CENTER, nameAr: 'الدقي', nameEn: 'Dokki' },
          ]),
        },
      ],
    });
    TestBed.inject(LanguageService).use(lang, false);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/configuration');
    await settle();
    await choose('center-picker', centerId, page());
    if (doctorId) {
      await choose('doctor-picker', doctorId);
    }
  }

  async function settle() {
    for (let i = 0; i < 2; i++) {
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await harness.fixture.whenStable();
  }

  const page = () => harness.routeNativeElement as HTMLElement;
  const card = () => page().querySelector('clg-doctor-hours-card') as HTMLElement;
  const all = (id: string, root: ParentNode = card()) => [
    ...root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
  ];
  const one = (id: string, root: ParentNode = card()) => {
    const found = all(id, root)[0];
    if (!found) {
      throw new Error(`No ${id} on the page`);
    }
    return found;
  };
  const day = (index: number) => all('day')[index];
  const time = (dayIndex: number, index: number, field: 'from' | 'to') =>
    one(field, all('period', day(dayIndex))[index]).querySelector('input') as HTMLInputElement;
  const periodsOf = (index: number) =>
    all('period', day(index)).map((_, i) => ({
      from: time(index, i, 'from').value,
      to: time(index, i, 'to').value,
    }));
  const doctorOptions = () =>
    [...one('doctor-picker').querySelectorAll('option')].map((o) => o.textContent?.trim());
  const slot = () => one('slot').querySelector<HTMLInputElement>('input:checked')?.value;

  async function click(id: string, root: ParentNode = card()) {
    one(id, root).click();
    await settle();
  }

  async function choose(id: string, value: string, root: ParentNode = card()) {
    const select = one(id, root).querySelector('select') as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await settle();
  }

  async function pickSlot(value: number | 'default') {
    one('slot').querySelector<HTMLInputElement>(`input[value="${value}"]`)?.click();
    await settle();
  }

  async function fill(dayIndex: number, index: number, value: Period) {
    for (const field of ['from', 'to'] as const) {
      const box = time(dayIndex, index, field);
      box.value = value[field];
      box.dispatchEvent(new Event('input'));
    }
    await settle();
  }

  async function savedHours(): Promise<DoctorHours> {
    await click('save');
    expect(save).toHaveBeenCalledTimes(1);
    return save.calls.mostRecent().args[0];
  }

  function expectRefused(field: HTMLElement, message: string) {
    expect(save).not.toHaveBeenCalled();
    expect(field.getAttribute('aria-invalid')).toBe('true');
    const described = (field.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent?.trim())
      .join(' ');
    expect(described).toContain(message);
    expect(document.activeElement).toBe(field);
  }

  async function answer(id: 'confirm-ok' | 'confirm-cancel') {
    const button = document.querySelector<HTMLElement>(
      `.cdk-overlay-container [data-testid="${id}"]`,
    );
    expect(button).not.toBeNull();
    button?.click();
    await settle();
  }

  it('offers the active doctors and marks those without hours', async () => {
    await open();
    expect(doctorOptions().slice(1)).toEqual([
      'Sara Nabil',
      'Karim Fouad',
      'Laila Hassan',
      'Hany Samir',
      'Mona Refaat not set en',
    ]);
    expect(all('choose-doctor').length).toBe(1);
    expect(all('save').length).toBe(0);
  });

  it('a center without hours comes first; the doctors show once its hours are saved', async () => {
    await open(undefined, {}, FAKE_EMPTY_CENTER);
    expect(all('center-first').length).toBe(1);
    expect(all('doctor-picker').length).toBe(0);
    await click('set-hours', page());
    const saturday = all('day', page())[SATURDAY];
    await click('day-open', saturday);
    for (const field of ['from', 'to'] as const) {
      const box = one(field, saturday).querySelector('input') as HTMLInputElement;
      box.value = MORNING[field];
      box.dispatchEvent(new Event('input'));
    }
    await settle();
    await click('save', page());
    expect(all('center-first').length).toBe(0);
    expect(all('doctor-picker').length).toBe(1);
  });

  it('center default slot length: shown with its value and saved as null', async () => {
    await open('karim');
    expect(slot()).toBe('default');
    const labels = [...one('slot').querySelectorAll('label')].map((l) => l.textContent?.trim());
    expect(labels.length).toBe(7);
    expect(labels[0]).toBe('default en 30');
    await click('copy-center');
    expect((await savedHours()).slotMinutes).toBeNull();
  });

  it('own slot length: saved with the version, and back to the default', async () => {
    await open('sara');
    expect(slot()).toBe('30');
    await pickSlot(15);
    const hours = await savedHours();
    expect(hours.slotMinutes).toBe(15);
    expect(hours.version).toBe(1);
    expect(hours.centerId).toBe('full');
    await pickSlot('default');
    await click('save');
    expect(save.calls.mostRecent().args[0].slotMinutes).toBeNull();
    expect(save.calls.mostRecent().args[0].version).toBe(2);
  });

  it('saves a split shift and takes the "not set" marker away', async () => {
    await open('mona');
    expect(all('doctor-hours-not-set').length).toBe(1);
    await click('set-hours');
    await click('day-open', day(SUNDAY));
    await fill(SUNDAY, 0, EVENING);
    await click('add-period', day(SUNDAY));
    await fill(SUNDAY, 1, MORNING);
    expect((await savedHours()).days).toEqual([[], [MORNING, EVENING], [], [], [], [], []]);
    expect(doctorOptions()).toContain('Mona Refaat');
  });

  it("copies the center's hours", async () => {
    await open('mona', { centerDays: SPLIT_WEEK });
    await click('copy-center');
    expect(periodsOf(SATURDAY)).toEqual(SPLIT_WEEK[SATURDAY]);
    expect((await savedHours()).days).toEqual(SPLIT_WEEK);
  });

  describe('checks', () => {
    async function openSunday(value: Period, options: Options = {}) {
      await open('mona', { centerDays: SPLIT_WEEK, ...options });
      await click('set-hours');
      await click('day-open', day(SUNDAY));
      await fill(SUNDAY, 0, value);
      await click('save');
    }
    const shifts = SPLIT_WEEK[SUNDAY].map(range).join(' · ');

    it('the end is after the start', async () => {
      await openSunday({ from: '12:00', to: '11:00' });
      expectRefused(time(SUNDAY, 0, 'to'), 'scheduler.configuration.errors.endAfterStart');
    });

    it('periods of a day do not overlap', async () => {
      await open('mona', { centerDays: SPLIT_WEEK });
      await click('set-hours');
      await click('day-open', day(SUNDAY));
      await fill(SUNDAY, 0, MORNING);
      await click('add-period', day(SUNDAY));
      await fill(SUNDAY, 1, { from: '13:00', to: '14:00' });
      await click('save');
      expectRefused(time(SUNDAY, 1, 'from'), 'scheduler.configuration.errors.overlap');
    });

    it("starts before the center's hours", async () => {
      await openSunday({ from: '08:00', to: '12:00' });
      expectRefused(time(SUNDAY, 0, 'from'), `outside en ${shifts}`);
    });

    it("ends after the center's hours", async () => {
      await openSunday({ from: '18:00', to: '23:00' });
      expectRefused(time(SUNDAY, 0, 'to'), `outside en ${shifts}`);
      await fill(SUNDAY, 0, EVENING);
      expect(all('time-error').length).toBe(0);
    });

    it("runs through the center's break", async () => {
      await openSunday({ from: '10:00', to: '20:00' });
      expectRefused(time(SUNDAY, 0, 'to'), `break en ${shifts}`);
    });

    for (const [lang, name] of [
      ['ar', 'الدقي'],
      ['en', 'Dokki'],
    ] as const) {
      it(`${lang}: overlaps with the hours in another center`, async () => {
        const elsewhere = { doctorId: 'mona', days: [[], [EVENING], [], [], [], [], []] };
        await openSunday({ from: '20:00', to: '22:00' }, { lang, elsewhere });
        expectRefused(
          time(SUNDAY, 0, 'from'),
          `other ${lang} \u{2068}${name}\u{2069} ${range(EVENING)}`,
        );
        // Right after the hours there is fine.
        await fill(SUNDAY, 0, { from: '21:00', to: '22:00' });
        expect(all('time-error').length).toBe(0);
      });
    }
  });

  it('a day the center is closed is read-only and saved as a day off', async () => {
    const centerDays = SPLIT_WEEK.map((periods, i) => (i === SUNDAY ? [] : periods));
    await open('sara', { centerDays });
    for (const closed of [SUNDAY, FRIDAY]) {
      expect(all('center-closed', day(closed)).length).toBe(1);
      expect(day(closed).querySelectorAll('input, button').length).toBe(0);
    }
    expect(all('center-closed', day(MONDAY)).length).toBe(0);
    // The hidden hours are no change by the user.
    expect(one('unsaved').textContent?.trim()).toBe('');
    await pickSlot(20);
    const hours = await savedHours();
    expect(hours.days?.[SATURDAY]).toEqual([MORNING, EVENING]);
    expect(hours.days?.[SUNDAY]).toEqual([]);
  });

  it('409: shows how many appointments are affected and keeps the form', async () => {
    await open('sara');
    await pickSlot(15);
    api.failNext('has-appointments');
    await click('save');
    expect(one('has-appointments').textContent).toContain('affected en 3');
    expect(slot()).toBe('15');
    await click('save');
    expect(all('has-appointments').length).toBe(0);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('412: keeps the form and loads the latest version only on Reload', async () => {
    await open('sara');
    await pickSlot(15);
    api.failNext('stale');
    await click('save');
    expect(all('stale').length).toBe(1);
    expect(slot()).toBe('15');
    await click('reload');
    expect(all('stale').length).toBe(0);
    expect(slot()).toBe('30');
  });

  it('a failed load can be tried again', async () => {
    await open();
    api.failNext('server');
    await choose('doctor-picker', 'sara');
    expect(all('load-error').length).toBe(1);
    await click('retry');
    expect(all('load-error').length).toBe(0);
    expect(all('day').length).toBe(7);
  });

  it('asks before another doctor or center is shown, or the page is left', async () => {
    await open('sara');
    await pickSlot(15);
    await choose('doctor-picker', 'karim');
    await answer('confirm-cancel');
    expect(one('doctor-picker').querySelector('select')?.value).toBe('sara');
    expect(slot()).toBe('15');
    await choose('center-picker', FAKE_EMPTY_CENTER, page());
    await answer('confirm-cancel');
    expect(slot()).toBe('15');
    const leaving = TestBed.inject(Router).navigateByUrl('/away');
    await new Promise((resolve) => setTimeout(resolve, 50));
    document
      .querySelector<HTMLElement>('.cdk-overlay-container [data-testid="confirm-cancel"]')
      ?.click();
    expect(await leaving).toBeFalse();
    await choose('doctor-picker', 'karim');
    await answer('confirm-ok');
    expect(slot()).toBe('default');
  });

  for (const { lang, dir, doctor, first } of [
    { lang: 'ar', dir: 'rtl', doctor: 'سارة نبيل', first: 'السبت' },
    { lang: 'en', dir: 'ltr', doctor: 'Sara Nabil', first: 'Saturday' },
  ] as const) {
    it(`${lang}: ${dir}, names and texts in the language`, async () => {
      await open('sara', { lang });
      expect(getComputedStyle(card()).direction).toBe(dir);
      expect(one('section-card-title').textContent).toContain(`doctor ${lang}`);
      expect(doctorOptions()).toContain(doctor);
      expect(one('slot').textContent).toContain(`default ${lang} 30`);
      expect(day(SATURDAY).textContent).toContain(first);
      expect(getComputedStyle(time(SATURDAY, 0, 'from')).direction).toBe('ltr');
    });
  }
});
