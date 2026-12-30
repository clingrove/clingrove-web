import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import { FAKE_EMPTY_CENTER, FakeSchedulerApi } from '../../../testing/src/public-api';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS } from '../data/scheduler-centers';
import { CenterConfig, Period } from '../data/scheduler.models';
import { SCHEDULER_ROUTES } from '../scheduler.routes';

const MORNING: Period = { from: '10:00', to: '14:00' };
const EVENING: Period = { from: '18:00', to: '21:00' };
const SATURDAY = 0;
const SUNDAY = 1;
const MONDAY = 2;
const FRIDAY = 6;

// The real texts belong to the app; its own spec checks them.
const texts = (lang: string) => ({
  scheduler: {
    configuration: {
      center: { title: `settings ${lang}` },
      errors: { overlap: `overlap ${lang} {{period}}` },
      hasAppointments: `affected ${lang} {{count}}`,
    },
  },
});

describe('ConfigurationPage', () => {
  let harness: RouterTestingHarness;
  let api: FakeSchedulerApi;
  let save: jasmine.Spy<SchedulerApi['saveCenterConfig']>;

  /** Opens the page on a center; without one it stays on the picker. */
  async function open(centerId?: string, lang: Language = 'en') {
    api = new FakeSchedulerApi({
      viewer: () => ({ roles: ['ORG_ADMIN'] }),
      delayMs: 0,
      today: '2026-03-01',
    });
    save = spyOn(api, 'saveCenterConfig').and.callThrough();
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
    if (centerId) {
      await choose('center-picker', centerId);
    }
  }

  /** Opens the center without hours and starts a week with these days open. */
  async function openWeek(...openDays: number[]) {
    await open(FAKE_EMPTY_CENTER);
    await click('set-hours');
    for (const index of openDays) {
      await toggle(index);
    }
  }

  async function settle() {
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await harness.fixture.whenStable();
  }

  const page = () => harness.routeNativeElement as HTMLElement;
  const all = (id: string, root: ParentNode = page()) => [
    ...root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
  ];
  const one = (id: string, root: ParentNode = page()) => {
    const found = all(id, root)[0];
    if (!found) {
      throw new Error(`No ${id} on the page`);
    }
    return found;
  };
  const day = (index: number) => all('day')[index];
  const period = (dayIndex: number, index: number) => all('period', day(dayIndex))[index];
  const time = (dayIndex: number, index: number, field: 'from' | 'to') =>
    one(field, period(dayIndex, index)).querySelector('input') as HTMLInputElement;
  const periodsOf = (index: number) =>
    all('period', day(index)).map((_, i) => ({
      from: time(index, i, 'from').value,
      to: time(index, i, 'to').value,
    }));

  async function click(id: string, root: ParentNode = page()) {
    one(id, root).click();
    await settle();
  }

  async function toggle(index: number) {
    await click('day-open', day(index));
  }

  async function choose(id: string, value: string) {
    const select = one(id).querySelector('select') as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await settle();
  }

  const slot = () => one('slot').querySelector<HTMLInputElement>('input:checked')?.value;

  async function pickSlot(minutes: number) {
    one('slot').querySelector<HTMLInputElement>(`input[value="${minutes}"]`)?.click();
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

  async function savedConfig(): Promise<CenterConfig> {
    await click('save');
    expect(save).toHaveBeenCalledTimes(1);
    return save.calls.mostRecent().args[0];
  }

  /** The text the field's aria-describedby points to. */
  const describedBy = (element: HTMLElement) =>
    (element.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent?.trim())
      .join(' ');

  function expectRefused(field: HTMLElement, message: string) {
    expect(save).not.toHaveBeenCalled();
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(describedBy(field)).toContain(message);
    expect(document.activeElement).toBe(field);
  }

  const error = (name: string) => `scheduler.configuration.errors.${name}`;

  // The dialog is in the CDK overlay, outside the page.
  const dialogButton = (id: string) =>
    document.querySelector<HTMLElement>(`.cdk-overlay-container [data-testid="${id}"]`);

  async function answer(id: 'confirm-ok' | 'confirm-cancel') {
    const button = dialogButton(id);
    expect(button).not.toBeNull();
    button?.click();
    await settle();
  }

  it('asks for a center first, then shows its slot length and hours', async () => {
    await open();
    expect(all('choose-center').length).toBe(1);
    expect(all('save').length).toBe(0);
    await choose('center-picker', 'full');
    expect(slot()).toBe('30');
    expect(all('day').length).toBe(7);
    // Until 24:00, which a time field shows as 00:00 with a hint.
    expect(periodsOf(SATURDAY)).toEqual([{ from: '09:00', to: '00:00' }]);
    expect(describedBy(time(SATURDAY, 0, 'to'))).toBe('scheduler.configuration.center.midnight');
  });

  it('shows the closed dates of the chosen center', async () => {
    await open('full');
    expect(all('closed-date-row').length + all('no-closed-dates').length).toBe(1);
    await choose('center-picker', FAKE_EMPTY_CENTER);
    expect(all('no-closed-dates').length).toBe(1);
  });

  it('offers the six slot lengths and saves the chosen one with the version', async () => {
    await open('full');
    const options = [...one('slot').querySelectorAll('input')].map((o) => o.value);
    expect(options).toEqual(['10', '15', '20', '30', '45', '60']);
    await pickSlot(15);
    const config = await savedConfig();
    expect(config.defaultSlotMinutes).toBe(15);
    expect(config.version).toBe(1);
    expect(config.days?.[SATURDAY]).toEqual([{ from: '09:00', to: '24:00' }]);
  });

  it('saves a split shift in time order, and the next save uses the new version', async () => {
    await openWeek(SATURDAY);
    await fill(SATURDAY, 0, EVENING);
    await click('add-period', day(SATURDAY));
    expect(document.activeElement).toBe(time(SATURDAY, 1, 'from'));
    await fill(SATURDAY, 1, MORNING);
    const config = await savedConfig();
    expect(config.days).toEqual([[MORNING, EVENING], [], [], [], [], [], []]);
    expect(config.version).toBe(0);
    expect(periodsOf(SATURDAY)).toEqual([MORNING, EVENING]);
    await click('save');
    expect(save.calls.mostRecent().args[0].version).toBe(1);
  });

  it('saves an end at midnight as 24:00', async () => {
    await openWeek(SATURDAY);
    await fill(SATURDAY, 0, { from: '18:00', to: '00:00' });
    expect((await savedConfig()).days?.[SATURDAY]).toEqual([{ from: '18:00', to: '24:00' }]);
  });

  describe('checks', () => {
    it('a stored slot length that is not offered must be chosen again', async () => {
      await open();
      const stored = { centerId: 'full', defaultSlotMinutes: 25, days: null, version: 1 };
      spyOn(api, 'centerConfig').and.returnValue(of(stored));
      await choose('center-picker', 'full');
      expect(slot()).toBeUndefined();
      await click('save');
      expect(save).not.toHaveBeenCalled();
      expect(describedBy(one('slot'))).toContain(error('slotRequired'));
      expect(document.activeElement).toBe(one('slot').querySelector('input'));
    });

    it('both times are needed', async () => {
      await openWeek(SATURDAY);
      expect(all('time-error').length).toBe(0);
      await click('save');
      expect(all('time-error').length).toBe(2);
      expectRefused(time(SATURDAY, 0, 'from'), error('timeRequired'));
    });

    for (const to of ['09:00', '10:00']) {
      it(`the end is after the start: 10:00 to ${to}`, async () => {
        await openWeek(SATURDAY);
        await fill(SATURDAY, 0, { from: '10:00', to });
        await click('save');
        expectRefused(time(SATURDAY, 0, 'to'), error('endAfterStart'));
        await fill(SATURDAY, 0, MORNING);
        expect(all('time-error').length).toBe(0);
      });
    }

    it('periods of a day do not overlap', async () => {
      await openWeek(SATURDAY);
      await fill(SATURDAY, 0, MORNING);
      await click('add-period', day(SATURDAY));
      await fill(SATURDAY, 1, { from: '13:00', to: '15:00' });
      await click('save');
      expectRefused(
        time(SATURDAY, 1, 'from'),
        'overlap en \u{2066}10:00\u{2060}–\u{2060}14:00\u{2069}',
      );
      // Periods that only touch are fine.
      await fill(SATURDAY, 1, { from: '14:00', to: '15:00' });
      expect(all('time-error').length).toBe(0);
    });

    it('an open day has a period', async () => {
      await openWeek(SATURDAY);
      await click('remove-period', day(SATURDAY));
      expect(document.activeElement).toBe(one('add-period', day(SATURDAY)));
      await click('save');
      expectRefused(one('day-open', day(SATURDAY)), error('noPeriod'));
    });

    it('the focus goes to the first of several errors', async () => {
      await openWeek(SUNDAY, MONDAY);
      await fill(SUNDAY, 0, { from: '10:00', to: '09:00' });
      await click('save');
      expectRefused(time(SUNDAY, 0, 'to'), error('endAfterStart'));
    });
  });

  it('a closed day has no periods and is saved as an empty list', async () => {
    await openWeek(SATURDAY, SUNDAY);
    await fill(SATURDAY, 0, MORNING);
    await fill(SUNDAY, 0, EVENING);
    await toggle(SUNDAY);
    expect(periodsOf(SUNDAY)).toEqual([]);
    expect(all('add-period', day(SUNDAY)).length).toBe(0);
    const config = await savedConfig();
    expect(config.days?.[SATURDAY]).toEqual([MORNING]);
    expect(config.days?.[SUNDAY]).toEqual([]);
  });

  it('copies the periods of a day to the other open days only', async () => {
    await openWeek(SATURDAY);
    await fill(SATURDAY, 0, MORNING);
    expect(all('copy-day').length).toBe(0);
    await toggle(SUNDAY);
    await toggle(MONDAY);
    await click('add-period', day(SATURDAY));
    await fill(SATURDAY, 1, EVENING);
    await click('copy-day', day(SATURDAY));
    expect(periodsOf(SUNDAY)).toEqual([MORNING, EVENING]);
    expect(periodsOf(MONDAY)).toEqual([MORNING, EVENING]);
    expect(one('day-open', day(FRIDAY)).matches(':checked')).toBeFalse();
    // Copies, not the same rows.
    await fill(SUNDAY, 0, { from: '08:00', to: '09:00' });
    expect(periodsOf(MONDAY)).toEqual([MORNING, EVENING]);
  });

  it('409: shows how many appointments are affected and keeps the form', async () => {
    await openWeek(SATURDAY);
    await fill(SATURDAY, 0, MORNING);
    api.failNext('has-appointments');
    await click('save');
    expect(one('has-appointments').textContent).toContain('affected en 3');
    expect(periodsOf(SATURDAY)).toEqual([MORNING]);
    await click('save');
    expect(all('has-appointments').length).toBe(0);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('412: keeps the form and loads the latest version only on Reload', async () => {
    await open('full');
    await pickSlot(15);
    api.failNext('stale');
    await click('save');
    expect(one('stale').textContent).toContain('scheduler.configuration.stale.message');
    expect(slot()).toBe('15');
    await click('reload');
    expect(all('stale').length).toBe(0);
    expect(slot()).toBe('30');
  });

  it('hours not set: says so, and the slot length can be saved alone', async () => {
    await open(FAKE_EMPTY_CENTER);
    expect(all('hours-not-set').length).toBe(1);
    expect(all('day').length).toBe(0);
    await pickSlot(20);
    const config = await savedConfig();
    expect(config.days).toBeNull();
    expect(all('hours-not-set').length).toBe(1);
  });

  it('a failed load can be tried again', async () => {
    await open();
    api.failNext('server');
    await choose('center-picker', 'full');
    expect(all('load-error').length).toBe(1);
    await click('retry');
    expect(all('load-error').length).toBe(0);
    expect(all('day').length).toBe(7);
  });

  describe('unsaved changes', () => {
    const url = () => TestBed.inject(Router).url;

    /** Not settle(): the page is not stable while the navigation waits for the answer. */
    async function dialogOpens() {
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(dialogButton('confirm-ok')).not.toBeNull();
    }

    it('asks before another center is shown', async () => {
      await open('full');
      await pickSlot(15);
      await choose('center-picker', FAKE_EMPTY_CENTER);
      await answer('confirm-cancel');
      expect(one('center-picker').querySelector('select')?.value).toBe('full');
      expect(slot()).toBe('15');
      await choose('center-picker', FAKE_EMPTY_CENTER);
      await answer('confirm-ok');
      expect(all('hours-not-set').length).toBe(1);
    });

    it('asks before leaving the page', async () => {
      await open('full');
      await pickSlot(15);
      const router = TestBed.inject(Router);
      const stay = router.navigateByUrl('/away');
      await dialogOpens();
      dialogButton('confirm-cancel')?.click();
      expect(await stay).toBeFalse();
      expect(url()).toBe('/configuration');
      const leave = router.navigateByUrl('/away');
      await dialogOpens();
      dialogButton('confirm-ok')?.click();
      expect(await leave).toBeTrue();
      expect(url()).toBe('/away');
    });

    it('asks before the tab is closed, only when something changed', async () => {
      const closing = () => {
        // Karma takes this event for a page reload and fails the run.
        const karma = window.onbeforeunload;
        window.onbeforeunload = null;
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        window.onbeforeunload = karma;
        return event.defaultPrevented;
      };
      await open('full');
      expect(closing()).toBeFalse();
      await pickSlot(15);
      expect(closing()).toBeTrue();
      expect(one('unsaved').textContent).toContain('scheduler.configuration.unsaved');
      expect(one('save').textContent?.trim()).toBe('scheduler.configuration.center.save');
      await click('save');
      expect(one('unsaved').textContent?.trim()).toBe('');
      expect(closing()).toBeFalse();
    });

    it('does not ask after a save', async () => {
      await open('full');
      await pickSlot(15);
      await click('save');
      await TestBed.inject(Router).navigateByUrl('/away');
      expect(dialogButton('confirm-ok')).toBeNull();
      expect(url()).toBe('/away');
    });
  });

  const languages = [
    { lang: 'ar', dir: 'rtl', center: 'المعادي', first: 'السبت', last: 'الجمعة' },
    { lang: 'en', dir: 'ltr', center: 'Maadi', first: 'Saturday', last: 'Friday' },
  ] as const;

  for (const { lang, dir, center, first, last } of languages) {
    it(`${lang}: ${dir}, Saturday first, names and texts in the language`, async () => {
      await open('full', lang);
      expect(getComputedStyle(page()).direction).toBe(dir);
      expect(one('center-picker').textContent).toContain(center);
      expect(one('section-card-title').textContent).toContain(`settings ${lang}`);
      expect(day(SATURDAY).textContent).toContain(first);
      expect(day(FRIDAY).textContent).toContain(last);
      expect(getComputedStyle(time(SATURDAY, 0, 'from')).direction).toBe('ltr');
    });
  }

  it('the appointment types are outside the center picker: there before a center is chosen', async () => {
    await open();
    const organization = one('organization-settings');
    expect(all('choose-center').length).toBe(1);
    expect(all('type-name', organization).map((name) => name.textContent?.trim())).toEqual([
      'New visit',
      'Follow-up',
      'Procedure',
      'Home visit',
    ]);
    expect(organization.contains(one('center-picker'))).toBeFalse();
    await choose('center-picker', 'full');
    expect(all('type-name', one('organization-settings')).length).toBe(4);
  });
});
