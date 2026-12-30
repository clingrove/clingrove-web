import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Language, LanguageService, SHARED_TRANSLATIONS } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { ClgMultiSelect, ClgMultiSelectGroup } from './multi-select.component';

const GROUPS: ClgMultiSelectGroup[] = [
  {
    label: 'Cardiology',
    options: [
      { value: 'sara', label: 'Sara' },
      { value: 'hany', label: 'Hany' },
    ],
  },
  {
    label: 'Pediatrics',
    options: [
      { value: 'karim', label: 'Karim' },
      { value: 'laila', label: 'Laila' },
      { value: 'mona', label: 'Mona' },
    ],
  },
];
const ALL = ['sara', 'hany', 'karim', 'laila', 'mona'];

@Component({
  imports: [ClgMultiSelect],
  template: `
    <clg-multi-select
      labelKey="label"
      allKey="all"
      [groups]="groups()"
      [value]="value()"
      (valueChange)="value.set($event)"
    />
  `,
})
class Host {
  readonly groups = signal(GROUPS);
  readonly value = signal<string[]>(ALL);
}

describe('ClgMultiSelect', () => {
  async function render(value: string[] = ALL, lang: Language = 'en') {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            ar: { ...SHARED_TRANSLATIONS.ar, label: 'الأطباء', all: 'كل الأطباء' },
            en: { ...SHARED_TRANSLATIONS.en, label: 'Doctors', all: 'All doctors' },
          },
          translocoConfig: {
            availableLangs: ['ar', 'en'],
            defaultLang: 'ar',
            reRenderOnLangChange: true,
          },
          preloadLangs: true,
        }),
      ],
      providers: [provideZonelessChangeDetection()],
    });
    TestBed.inject(LanguageService).use(lang, false);
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.value.set(value);
    // Focus moves only between elements that are in the page.
    document.body.appendChild(fixture.nativeElement);
    const settle = async () => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 10));
      await fixture.whenStable();
    };
    await settle();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    const open = async () => {
      button.click();
      await settle();
    };
    const press = async (key: string, keyCode: number, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', {
        key,
        keyCode,
        bubbles: true,
        cancelable: true,
        ...init,
      } as KeyboardEventInit);
      document.activeElement?.dispatchEvent(event);
      await settle();
    };
    return { fixture, host: fixture.componentInstance, button, open, press, settle };
  }

  const panel = () => document.querySelector<HTMLElement>('[data-testid="multi-select-panel"]');
  const selectAll = () =>
    document.querySelector<HTMLInputElement>('[data-testid="multi-select-all"]')!;
  const option = (value: string) =>
    document.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)!;
  const focused = () => (document.activeElement as HTMLElement).dataset['value'];

  it('the button reads "all" or how many are ticked, with its label', async () => {
    const { fixture, host, button, settle } = await render();
    expect(button.textContent?.trim()).toBe('All doctors');
    expect(fixture.nativeElement.querySelector('[data-filtered]')).toBeNull();
    host.value.set(['sara', 'mona']);
    await settle();
    expect(button.textContent?.trim()).toBe('2 of 5');
    // Marked as narrowed down, next to the count that says so.
    expect(fixture.nativeElement.querySelector('[data-filtered]')).not.toBeNull();
    const names = button.getAttribute('aria-labelledby')!.split(' ');
    expect(names.map((id) => document.getElementById(id)?.textContent?.trim())).toEqual([
      'Doctors',
      '2 of 5',
    ]);
    // A value without an option does not count.
    host.value.set(['sara', 'gone']);
    await settle();
    expect(button.textContent?.trim()).toBe('1 of 5');
    host.groups.set([]);
    await fixture.whenStable();
    expect(button.disabled).toBeTrue();
  });

  it('a click ticks or unticks an option and the list stays open', async () => {
    const { host, open, settle } = await render(['sara']);
    await open();
    expect(option('sara').getAttribute('aria-selected')).toBe('true');
    expect(option('karim').getAttribute('aria-selected')).toBe('false');
    option('karim').click();
    await settle();
    option('hany').click();
    await settle();
    // In the order of the options, not of the clicks.
    expect(host.value()).toEqual(['sara', 'hany', 'karim']);
    option('sara').click();
    await settle();
    expect(host.value()).toEqual(['hany', 'karim']);
    expect(panel()).not.toBeNull();
  });

  it('Select all: ticked, mixed or empty, and ticks or clears everything', async () => {
    const { host, open, settle } = await render(['sara']);
    await open();
    expect(selectAll().indeterminate).toBeTrue();
    expect(selectAll().checked).toBeFalse();
    selectAll().click();
    await settle();
    expect(host.value()).toEqual(ALL);
    expect(selectAll().indeterminate).toBeFalse();
    expect(selectAll().checked).toBeTrue();
    selectAll().click();
    await settle();
    expect(host.value()).toEqual([]);
    expect(selectAll().indeterminate).toBeFalse();
    expect(selectAll().checked).toBeFalse();
  });

  it('shows the options in named groups', async () => {
    const { open } = await render();
    await open();
    const groups = [...panel()!.querySelectorAll('[role="listbox"] [role="group"]')];
    const name = (group: Element) =>
      document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent?.trim();
    expect(groups.map(name)).toEqual(['Cardiology', 'Pediatrics']);
    expect(groups.map((group) => group.querySelectorAll('[role="option"]').length)).toEqual([2, 3]);
  });

  it('works with the keyboard alone', async () => {
    const { host, button, open, press } = await render([]);
    button.focus();
    await open();
    expect(document.activeElement).toBe(selectAll());
    await press('ArrowDown', 40);
    expect(focused()).toBe('sara');
    await press('ArrowDown', 40);
    await press('ArrowDown', 40);
    // Over the group's border.
    expect(focused()).toBe('karim');
    await press(' ', 32);
    expect(host.value()).toEqual(['karim']);
    await press('End', 35);
    await press('Enter', 13);
    expect(host.value()).toEqual(['karim', 'mona']);
    await press('Home', 36);
    expect(focused()).toBe('sara');
    await press('a', 65, { ctrlKey: true });
    expect(host.value()).toEqual(ALL);
    await press('Escape', 27);
    expect(panel()).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('a click outside closes it', async () => {
    const { button, open, settle } = await render();
    await open();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    await settle();
    expect(panel()).toBeNull();
  });

  for (const { lang, dir, all, count, selectAllText } of [
    { lang: 'ar', dir: 'rtl', all: 'كل الأطباء', count: '1 من 5', selectAllText: 'تحديد الكل' },
    { lang: 'en', dir: 'ltr', all: 'All doctors', count: '1 of 5', selectAllText: 'Select all' },
  ] as const) {
    it(`${lang}: texts and ${dir} list`, async () => {
      const { host, button, open, settle } = await render(ALL, lang);
      expect(button.textContent?.trim()).toBe(all);
      host.value.set(['sara']);
      await settle();
      expect(button.textContent?.trim()).toBe(count);
      await open();
      expect(getComputedStyle(panel()!).direction).toBe(dir);
      expect(selectAll().parentElement?.textContent?.trim()).toBe(selectAllText);
    });
  }
});
