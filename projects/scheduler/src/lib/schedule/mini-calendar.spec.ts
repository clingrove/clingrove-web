import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Language, LanguageService, SHARED_TRANSLATIONS } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { MiniCalendar } from './mini-calendar';
import { DateRange } from './schedule-range';

@Component({
  imports: [MiniCalendar],
  template: `
    <clg-mini-calendar
      today="2026-03-01"
      [date]="date()"
      [range]="range()"
      (pick)="picked.set($event)"
    />
  `,
})
class Host {
  readonly date = signal('2026-03-01');
  readonly range = signal<DateRange | null>({ from: '2026-02-28', to: '2026-03-06' });
  readonly picked = signal('');
}

describe('MiniCalendar', () => {
  async function render(lang: Language = 'en') {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: SHARED_TRANSLATIONS.ar, en: SHARED_TRANSLATIONS.en },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: 'ar' },
          preloadLangs: true,
        }),
      ],
      providers: [provideZonelessChangeDetection()],
    });
    TestBed.inject(LanguageService).use(lang, false);
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const day = (date: string) => root.querySelector<HTMLElement>(`[data-day="${date}"]`)!;
    const title = () => root.querySelector('[data-testid="mini-title"]')!.textContent!.trim();
    const settle = async () => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 10));
    };
    return { fixture, host: fixture.componentInstance, root, day, title, settle };
  }

  afterEach(() => document.body.querySelector('ng-component, [ng-version]')?.remove());

  it('shows the month of the date in whole weeks from Saturday', async () => {
    const { root, title } = await render();
    expect(title()).toBe('March 2026');
    const dates = [...root.querySelectorAll<HTMLElement>('[data-testid="mini-day"]')].map(
      (button) => button.dataset['day'],
    );
    expect(dates.length).toBe(35);
    expect(dates[0]).toBe('2026-02-28');
    expect(dates.at(-1)).toBe('2026-04-03');
  });

  it('marks the shown dates and today, in words too', async () => {
    const { day } = await render();
    expect(day('2026-03-06').getAttribute('aria-pressed')).toBe('true');
    expect(day('2026-03-07').getAttribute('aria-pressed')).toBe('false');
    expect(day('2026-03-01').getAttribute('aria-current')).toBe('date');
    expect(day('2026-03-02').getAttribute('aria-current')).toBeNull();
    expect(day('2026-03-02').getAttribute('aria-label')).toMatch(/^Monday,? 2 March 2026$/);
  });

  it('says which date was picked, and follows the date it is given', async () => {
    const { host, day, title, settle } = await render();
    day('2026-03-17').click();
    expect(host.picked()).toBe('2026-03-17');
    // Picking does not move it: the parent decides.
    expect(title()).toBe('March 2026');
    host.date.set('2026-05-20');
    await settle();
    expect(title()).toBe('May 2026');
  });

  it('the arrows show another month without picking', async () => {
    const { host, root, title, settle } = await render();
    root.querySelector<HTMLElement>('[data-testid="mini-next"]')!.click();
    await settle();
    expect(title()).toBe('April 2026');
    root.querySelector<HTMLElement>('[data-testid="mini-previous"]')!.click();
    root.querySelector<HTMLElement>('[data-testid="mini-previous"]')!.click();
    await settle();
    expect(title()).toBe('February 2026');
    expect(host.picked()).toBe('');
  });

  it('keyboard: one Tab stop, the arrows move by a day or a week, into the next month', async () => {
    const { root, day, title, settle } = await render();
    const stops = () => root.querySelectorAll('[data-testid="mini-day"][tabindex="0"]');
    expect(stops().length).toBe(1);
    const press = async (key: string) => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
      await settle();
    };
    day('2026-03-01').focus();
    await press('ArrowRight');
    expect((document.activeElement as HTMLElement).dataset['day']).toBe('2026-03-02');
    await press('ArrowDown');
    expect((document.activeElement as HTMLElement).dataset['day']).toBe('2026-03-09');
    for (let i = 0; i < 4; i++) {
      await press('ArrowDown');
    }
    expect(title()).toBe('April 2026');
    expect((document.activeElement as HTMLElement).dataset['day']).toBe('2026-04-06');
    expect(stops().length).toBe(1);
  });

  it('in Arabic the left arrow is the day after', async () => {
    const { day, title, settle } = await render('ar');
    expect(title()).toContain('مارس');
    day('2026-03-01').focus();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }),
    );
    await settle();
    expect((document.activeElement as HTMLElement).dataset['day']).toBe('2026-03-02');
  });
});
