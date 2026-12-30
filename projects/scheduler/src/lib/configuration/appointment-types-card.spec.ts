import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Language, LanguageService } from '@clingrove/i18n';
import { ClgDialogService, ToastService } from '@clingrove/ui';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { FakeSchedulerApi } from '../../../testing/src/public-api';
import { SchedulerApi } from '../data/scheduler-api';
import { AppointmentType } from '../data/scheduler.models';
import { AppointmentTypesCard } from './appointment-types-card';

const NEW_VISIT: AppointmentType = {
  id: 'new-visit',
  nameAr: 'كشف جديد',
  nameEn: 'New visit',
  slots: 1,
  active: true,
  version: 1,
};

// The real texts belong to the app; its own spec checks them.
const texts = (lang: string) => ({
  scheduler: {
    configuration: {
      appointmentTypes: {
        title: `types ${lang}`,
        slotsHelp: `help ${lang}`,
        deactivateType: `deactivate ${lang} {{name}}`,
      },
    },
  },
});

describe('AppointmentTypesCard', () => {
  let fixture: ComponentFixture<AppointmentTypesCard>;
  let api: FakeSchedulerApi;
  let add: jasmine.Spy<SchedulerApi['addAppointmentType']>;
  let save: jasmine.Spy<SchedulerApi['saveAppointmentType']>;

  async function open(lang: Language = 'en', roles: string[] = ['ORG_ADMIN']) {
    api = new FakeSchedulerApi({ viewer: () => ({ roles }), delayMs: 0, today: '2026-03-01' });
    add = spyOn(api, 'addAppointmentType').and.callThrough();
    save = spyOn(api, 'saveAppointmentType').and.callThrough();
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
      providers: [provideZonelessChangeDetection(), { provide: SchedulerApi, useValue: api }],
    });
    TestBed.inject(LanguageService).use(lang, false);
    fixture = TestBed.createComponent(AppointmentTypesCard);
    await settle();
  }

  afterEach(() => TestBed.inject(ClgDialogService).closeAll());

  async function settle() {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
  }

  // Dialogs are in the CDK overlay, outside the card.
  const all = (id: string, root: ParentNode = document) => [
    ...root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
  ];
  const one = (id: string, root: ParentNode = document) => {
    const found = all(id, root)[0];
    if (!found) {
      throw new Error(`No ${id} on the page`);
    }
    return found;
  };
  const text = (element: HTMLElement) => element.textContent?.trim();
  const key = (name: string) => `scheduler.configuration.appointmentTypes.${name}`;
  const names = () => all('type-name').map(text);
  const statuses = () => all('type-status').map(text);
  const row = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      `[data-testid="type-row"][data-id="${id}"]`,
    ) as HTMLElement;
  const box = (lang: 'ar' | 'en') =>
    one(`bilingual-${lang}`).querySelector('input') as HTMLInputElement;
  const slotRadios = () => [...one('type-slots').querySelectorAll<HTMLInputElement>('input')];
  const toastKeys = () =>
    TestBed.inject(ToastService)
      .toasts()
      .map((toast) => toast.messageKey);
  const dialogOpen = () => all('type-save').length === 1;

  async function click(id: string, root: ParentNode = document) {
    one(id, root).click();
    await settle();
  }

  async function type(lang: 'ar' | 'en', value: string) {
    box(lang).value = value;
    box(lang).dispatchEvent(new Event('input'));
    await settle();
  }

  async function pickSlots(count: number) {
    slotRadios()[count - 1].click();
    await settle();
  }

  function expectFieldError(lang: 'ar' | 'en', message: string) {
    const input = box(lang);
    const error = one('input-error', one(`bilingual-${lang}`));
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(text(error)).toBe(message);
    expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(error.id);
  }

  it('lists every type with its name, slots and state', async () => {
    await open();
    expect(text(one('section-card-title'))).toBe('types en');
    expect(names()).toEqual(['New visit', 'Follow-up', 'Procedure', 'Home visit']);
    expect(all('type-slot-count').map(text)).toEqual(
      [1, 1, 2, 1].map((count) => key(`slotsCount.${count}`)),
    );
    expect(statuses()).toEqual([
      'common.status.active',
      'common.status.active',
      'common.status.active',
      'common.status.inactive',
    ]);
  });

  it('adds an active type with both names and a number of slots', async () => {
    await open();
    await click('add-type');
    await type('ar', '  استشارة ');
    await type('en', 'Consultation');
    await pickSlots(3);
    await click('type-save');
    expect(add).toHaveBeenCalledOnceWith({
      nameAr: 'استشارة',
      nameEn: 'Consultation',
      slots: 3,
      active: true,
    });
    expect(dialogOpen()).toBeFalse();
    expect(names()).toContain('Consultation');
    expect(text(all('type-slot-count')[4])).toBe(key('slotsCount.3'));
    expect(toastKeys()).toEqual([key('added')]);
  });

  it('offers 1 to 4 slots and explains that the minutes depend on the doctor', async () => {
    await open();
    await click('add-type');
    expect(slotRadios().map((radio) => radio.value)).toEqual(['1', '2', '3', '4']);
    expect(slotRadios().map((radio) => radio.checked)).toEqual([true, false, false, false]);
    const help = one('slots-help');
    expect(text(help)).toBe('help en');
    expect(one('type-slots').getAttribute('aria-describedby')).toBe(help.id);
  });

  it('needs both names: the messages are tied to the fields and the first one gets the focus', async () => {
    await open();
    await click('add-type');
    await type('en', '   ');
    await click('type-save');
    expect(add).not.toHaveBeenCalled();
    expectFieldError('ar', 'errors.validation.not-blank');
    expectFieldError('en', 'errors.validation.not-blank');
    expect(document.activeElement).toBe(box('ar'));
  });

  it('refuses a name another type has, in either language', async () => {
    await open();
    await click('add-type');
    await type('ar', 'استشارة');
    await type('en', ' new  VISIT ');
    await click('type-save');
    expect(add).not.toHaveBeenCalled();
    expectFieldError('en', 'errors.appointment-type.duplicate-name');
    expect(document.activeElement).toBe(box('en'));
    // An inactive type keeps its name too.
    await type('en', 'Consultation');
    await type('ar', 'زيارة منزلية');
    await click('type-save');
    expect(add).not.toHaveBeenCalled();
    expectFieldError('ar', 'errors.appointment-type.duplicate-name');
    expect(document.activeElement).toBe(box('ar'));
  });

  it('edits a type and sends the version that was read', async () => {
    await open();
    await click('edit-type', row('new-visit'));
    expect(box('ar').value).toBe('كشف جديد');
    expect(box('en').value).toBe('New visit');
    await type('en', 'First visit');
    await pickSlots(2);
    await click('type-save');
    expect(save).toHaveBeenCalledOnceWith({ ...NEW_VISIT, nameEn: 'First visit', slots: 2 });
    expect(names()[0]).toBe('First visit');
    expect(text(all('type-slot-count')[0])).toBe(key('slotsCount.2'));
    expect(toastKeys()).toEqual([key('saved')]);
  });

  it('deactivates and reactivates a type, never deleting it', async () => {
    await open();
    await click('toggle-type', row('new-visit'));
    expect(save).toHaveBeenCalledOnceWith({ ...NEW_VISIT, active: false });
    expect(names().length).toBe(4);
    expect(statuses()[0]).toBe('common.status.inactive');
    expect(text(one('toggle-type', row('new-visit')))).toBe(key('reactivate'));
    await click('toggle-type', row('new-visit'));
    expect(save.calls.mostRecent().args[0]).toEqual({ ...NEW_VISIT, active: true, version: 2 });
    expect(statuses()[0]).toBe('common.status.active');
    expect(toastKeys()).toEqual([key('deactivated'), key('reactivated')]);
  });

  it('keeps the last active type active, with the reason next to its button', async () => {
    await open();
    await click('toggle-type', row('new-visit'));
    await click('toggle-type', row('follow-up'));
    save.calls.reset();
    const button = one('toggle-type', row('procedure'));
    button.focus();
    await click('toggle-type', row('procedure'));
    expect(save).not.toHaveBeenCalled();
    const message = one('last-active', row('procedure'));
    expect(text(message)).toBe(key('lastActive'));
    expect(button.getAttribute('aria-describedby')).toBe(message.id);
    expect(document.activeElement).toBe(button);
    expect(statuses()[2]).toBe('common.status.active');
    // With another active type it can go.
    await click('toggle-type', row('home-visit'));
    await click('toggle-type', row('procedure'));
    expect(all('last-active').length).toBe(0);
    expect(statuses()[2]).toBe('common.status.inactive');
  });

  it('412 on save: says someone else changed it, and reload shows their version', async () => {
    await open();
    await click('edit-type', row('new-visit'));
    await firstValueFrom(api.saveAppointmentType({ ...NEW_VISIT, nameEn: 'Theirs', slots: 4 }));
    save.calls.reset();
    await type('en', 'Mine');
    await click('type-save');
    expect(text(one('type-stale'))).toBe('scheduler.configuration.stale.message');
    expect(box('en').value).toBe('Mine');
    expect(toastKeys()).toEqual([]);
    await click('type-reload');
    expect(all('type-stale').length).toBe(0);
    expect(box('en').value).toBe('Theirs');
    expect(slotRadios().map((radio) => radio.checked)).toEqual([false, false, false, true]);
    expect(names()[0]).toBe('Theirs');
    await type('en', 'Mine');
    await click('type-save');
    expect(save.calls.mostRecent().args[0]).toEqual({
      ...NEW_VISIT,
      nameEn: 'Mine',
      slots: 4,
      version: 2,
    });
    expect(names()[0]).toBe('Mine');
  });

  it('412 on deactivate: offers a reload of the list', async () => {
    await open();
    api.failNext('stale');
    await click('toggle-type', row('new-visit'));
    expect(text(one('types-stale'))).toBe('scheduler.configuration.stale.message');
    expect(statuses()[0]).toBe('common.status.active');
    await click('types-reload');
    expect(all('types-stale').length).toBe(0);
    expect(names().length).toBe(4);
  });

  it('asks before unsaved changes are dropped', async () => {
    await open();
    await click('add-type');
    await click('type-cancel');
    expect(dialogOpen()).toBeFalse();
    await click('add-type');
    await type('en', 'Consultation');
    await click('type-cancel');
    expect(text(one('confirm-message'))).toBe('scheduler.configuration.leave.message');
    await click('confirm-cancel');
    expect(box('en').value).toBe('Consultation');
    await click('dialog-close');
    await click('confirm-ok');
    expect(dialogOpen()).toBeFalse();
    expect(add).not.toHaveBeenCalled();
  });

  for (const role of ['RECEPTIONIST', 'DOCTOR']) {
    it(`${role} cannot add or change a type`, async () => {
      await open('en', [role]);
      await click('add-type');
      await type('ar', 'استشارة');
      await type('en', 'Consultation');
      await click('type-save');
      expect(add).toHaveBeenCalledTimes(1);
      expect(dialogOpen()).toBeTrue();
      await click('type-cancel');
      await click('confirm-ok');
      await click('toggle-type', row('new-visit'));
      expect(save).toHaveBeenCalledTimes(1);
      expect(names()).toEqual(['New visit', 'Follow-up', 'Procedure', 'Home visit']);
      expect(statuses()[0]).toBe('common.status.active');
      expect(toastKeys()).not.toContain(key('added'));
      expect(toastKeys()).not.toContain(key('deactivated'));
    });
  }

  const languages: Record<Language, { dir: string; names: string[] }> = {
    ar: { dir: 'rtl', names: ['كشف جديد', 'متابعة', 'إجراء', 'زيارة منزلية'] },
    en: { dir: 'ltr', names: ['New visit', 'Follow-up', 'Procedure', 'Home visit'] },
  };

  for (const [lang, expected] of Object.entries(languages) as [Language, typeof languages.ar][]) {
    it(`${lang}: names and texts in the language, the dialog ${expected.dir}`, async () => {
      await open(lang);
      expect(text(one('section-card-title'))).toBe(`types ${lang}`);
      expect(names()).toEqual(expected.names);
      expect(one('toggle-type', row('new-visit')).getAttribute('aria-label')).toBe(
        `deactivate ${lang} ${expected.names[0]}`,
      );
      await click('edit-type', row('new-visit'));
      expect(one('type-save').closest('[dir]')?.getAttribute('dir')).toBe(expected.dir);
      expect(text(one('slots-help'))).toBe(`help ${lang}`);
      // Each name is typed in its own direction, whatever the page language.
      expect(box('ar').dir).toBe('rtl');
      expect(box('en').dir).toBe('ltr');
    });
  }
});
