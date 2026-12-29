import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { ClgDialogService, ToastService } from '@clingrove/ui';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import { FAKE_EMPTY_CENTER, FakeSchedulerApi } from '../../../testing/src/public-api';
import { SchedulerApi } from '../data/scheduler-api';
import { ClosedDatesCard } from './closed-dates-card';
import { TODAY } from './closed-dates';

/** A Sunday. */
const NOW = '2026-03-01';
/** The example center is closed on this Saturday. */
const SEEDED = '2026-03-07';
/** Two appointments are booked in the example center. */
const BOOKED = '2026-03-03';
const FREE = '2026-03-05';

const CENTERS = [
  { id: 'full', nameAr: 'المعادي', nameEn: 'Maadi' },
  { id: FAKE_EMPTY_CENTER, nameAr: 'الدقي', nameEn: 'Dokki' },
  { id: 'third', nameAr: 'طنطا', nameEn: 'Tanta' },
];

// The real texts belong to the app; its own spec checks them.
const texts = (lang: string) => ({
  scheduler: {
    configuration: {
      closedDates: {
        title: `closed dates ${lang}`,
        removeDate: `remove ${lang} {{date}}`,
        confirm: { message: `confirm ${lang} {{date}}` },
        hasAppointments: `affected ${lang} {{count}}`,
        results: {
          summary: `${lang} {{closed}} {{already}} {{refused}} {{failed}}`,
          closed: `closed ${lang}`,
          refused: `refused ${lang} {{count}}`,
        },
      },
    },
  },
});

describe('ClosedDatesCard', () => {
  let fixture: ComponentFixture<ClosedDatesCard>;
  let api: FakeSchedulerApi;
  let add: jasmine.Spy<SchedulerApi['addClosedDate']>;
  let remove: jasmine.Spy<SchedulerApi['removeClosedDate']>;

  async function open(centerId = 'full', lang: Language = 'en') {
    api = new FakeSchedulerApi({
      viewer: () => ({ roles: ['ORG_ADMIN'] }),
      delayMs: 0,
      today: NOW,
    });
    add = spyOn(api, 'addClosedDate').and.callThrough();
    remove = spyOn(api, 'removeClosedDate').and.callThrough();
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
        { provide: SchedulerApi, useValue: api },
        { provide: TODAY, useValue: () => NOW },
      ],
    });
    TestBed.inject(LanguageService).use(lang, false);
    fixture = TestBed.createComponent(ClosedDatesCard);
    fixture.componentRef.setInput('centerId', centerId);
    fixture.componentRef.setInput('centers', CENTERS);
    await settle();
  }

  afterEach(() => TestBed.inject(ClgDialogService).closeAll());

  async function settle() {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
  }

  // Dialogs are in the CDK overlay, outside the card.
  const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
  const one = (id: string) => {
    const found = all(id)[0];
    if (!found) {
      throw new Error(`No ${id} on the page`);
    }
    return found;
  };
  const rows = () => all('closed-date-row').map((row) => row.dataset['date']);
  const dateBox = () => one('closed-date').querySelector('input') as HTMLInputElement;
  const toastKeys = () =>
    TestBed.inject(ToastService)
      .toasts()
      .map((toast) => toast.messageKey);
  const key = (name: string) => `scheduler.configuration.closedDates.${name}`;

  async function click(id: string) {
    one(id).click();
    await settle();
  }

  async function submit(date: string, { allCenters = false } = {}) {
    await click('add-closed-date');
    if (allCenters) {
      await click('all-centers');
    }
    dateBox().value = date;
    dateBox().dispatchEvent(new Event('input'));
    await click('closed-date-save');
  }

  function expectRefused(error: string) {
    expect(add).not.toHaveBeenCalled();
    expect(dateBox().getAttribute('aria-invalid')).toBe('true');
    expect(one('input-error').textContent).toContain(key(`errors.${error}`));
    expect(document.activeElement).toBe(dateBox());
  }

  it('adds a date: earliest first, and the save is announced', async () => {
    await open();
    expect(rows()).toEqual([SEEDED]);
    await submit(FREE);
    expect(add).toHaveBeenCalledOnceWith('full', FREE);
    expect(all('closed-date').length).toBe(0);
    expect(rows()).toEqual([FREE, SEEDED]);
    expect(toastKeys()).toEqual([key('added')]);
  });

  it('shows no past dates, and today still counts', async () => {
    await open(FAKE_EMPTY_CENTER);
    expect(all('no-closed-dates').length).toBe(1);
    spyOn(api, 'closedDates').and.returnValue(
      of(['2026-03-09', NOW, '2026-02-28'].map((date) => ({ centerId: 'third', date }))),
    );
    fixture.componentRef.setInput('centerId', 'third');
    await settle();
    expect(rows()).toEqual([NOW, '2026-03-09']);
    expect(all('no-closed-dates').length).toBe(0);
  });

  it('refuses a date that is already closed', async () => {
    await open();
    await submit(SEEDED);
    expectRefused('duplicate');
  });

  it('refuses a past date, but not today', async () => {
    await open(FAKE_EMPTY_CENTER);
    await submit('2026-02-28');
    expectRefused('past');
    dateBox().value = NOW;
    dateBox().dispatchEvent(new Event('input'));
    await settle();
    expect(all('input-error').length).toBe(0);
    await click('closed-date-save');
    expect(rows()).toEqual([NOW]);
  });

  it('needs a date', async () => {
    await open();
    await submit('');
    expectRefused('dateRequired');
  });

  it('409: shows how many appointments are affected and keeps the dialog', async () => {
    await open();
    await submit(BOOKED);
    expect(one('date-refused').textContent).toContain('affected en 2');
    expect(dateBox().value).toBe(BOOKED);
    expect(rows()).toEqual([SEEDED]);
  });

  it('all centers: a result for each, and a refusal does not undo the others', async () => {
    await open(FAKE_EMPTY_CENTER);
    const read = api.closedDates.bind(api);
    spyOn(api, 'closedDates').and.callFake((id) =>
      id === 'third' ? of([{ centerId: id, date: BOOKED }]) : read(id),
    );
    await submit(BOOKED, { allCenters: true });
    expect(all('result').map((row) => row.dataset['outcome'])).toEqual([
      'refused',
      'closed',
      'already',
    ]);
    expect(all('result')[0].textContent).toContain('Maadi');
    expect(all('result')[0].textContent).toContain('refused en 2');
    expect(add.calls.allArgs()).toEqual([
      ['full', BOOKED],
      [FAKE_EMPTY_CENTER, BOOKED],
    ]);
    const status = one('result-status');
    expect(status.getAttribute('role')).toBe('status');
    expect(status.textContent?.trim()).toBe('en 1 1 1 0');
    expect(document.activeElement).toBe(one('results-close'));
    await click('results-close');
    expect(rows()).toEqual([BOOKED]);
  });

  it('all centers: a date this center already has is a result, not an error', async () => {
    await open();
    await submit(SEEDED, { allCenters: true });
    expect(all('result')[0].dataset['outcome']).toBe('already');
  });

  it('all centers: a failed request is shown as not saved', async () => {
    await open();
    await click('add-closed-date');
    await click('all-centers');
    dateBox().value = FREE;
    dateBox().dispatchEvent(new Event('input'));
    api.failNext('server');
    await click('closed-date-save');
    expect(all('result').map((row) => row.dataset['outcome'])).toEqual([
      'failed',
      'closed',
      'closed',
    ]);
  });

  it('stays open while saving', async () => {
    await open();
    await click('add-closed-date');
    dateBox().value = FREE;
    dateBox().dispatchEvent(new Event('input'));
    one('closed-date-save').click();
    one('dialog-close').click();
    expect(all('closed-date').length).toBe(1);
    await settle();
    expect(all('closed-date').length).toBe(0);
    expect(rows()).toEqual([FREE, SEEDED]);
  });

  it('removes a date only after a confirmation', async () => {
    await open();
    await click('remove-closed-date');
    expect(one('confirm-message').textContent).toContain('confirm en Saturday');
    await click('confirm-cancel');
    expect(remove).not.toHaveBeenCalled();
    await click('remove-closed-date');
    await click('confirm-ok');
    expect(remove).toHaveBeenCalledOnceWith('full', SEEDED);
    expect(all('no-closed-dates').length).toBe(1);
    expect(toastKeys()).toEqual([key('removed')]);
    expect(document.activeElement).toBe(one('add-closed-date'));
  });

  it('a failed load can be tried again', async () => {
    await open();
    api.failNext('server');
    fixture.componentRef.setInput('centerId', 'third');
    await settle();
    expect(rows()).toEqual([]);
    expect((one('add-closed-date') as HTMLButtonElement).disabled).toBeTrue();
    await click('retry-closed-dates');
    expect(rows()).toEqual([SEEDED]);
  });

  const languages = [
    { lang: 'ar', dir: 'rtl', center: 'الدقي', weekday: 'السبت' },
    { lang: 'en', dir: 'ltr', center: 'Dokki', weekday: 'Saturday' },
  ] as const;

  for (const { lang, dir, center, weekday } of languages) {
    it(`${lang}: ${dir}, weekday, names and texts in the language`, async () => {
      await open('full', lang);
      expect(getComputedStyle(one('closed-date-row')).direction).toBe(dir);
      expect(one('section-card-title').textContent).toContain(`closed dates ${lang}`);
      expect(one('closed-date-row').textContent).toContain(weekday);
      expect(one('remove-closed-date').getAttribute('aria-label')).toContain(`remove ${lang}`);
      await submit(FREE, { allCenters: true });
      expect(getComputedStyle(one('result')).direction).toBe(dir);
      expect(all('result')[1].textContent).toContain(center);
      expect(all('result')[1].textContent).toContain(`closed ${lang}`);
    });
  }
});
