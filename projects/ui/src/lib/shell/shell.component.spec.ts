import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LANGUAGE_STORAGE_KEY, SHARED_TRANSLATIONS } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { ToastService } from '../toast/toast.service';
import { ClgMenuItem } from './menu';
import { ClgShell } from './shell.component';

const MENU: ClgMenuItem[] = [
  { labelKey: 'menu.all', route: '/all' },
  { labelKey: 'menu.admin', route: '/admin', roles: ['ORG_ADMIN'] },
  { labelKey: 'menu.centers', roles: ['ORG_ADMIN', 'CENTER_ADMIN'], disabled: true },
];

@Component({
  imports: [ClgShell],
  template: `<clg-shell [menu]="menu" [roles]="roles()" />`,
})
class Host {
  readonly menu = MENU;
  readonly roles = signal<string[]>([]);
}

const menuTexts = {
  ar: { app: { title: 'كلينغروف' }, menu: { all: 'الكل', admin: 'إدارة', centers: 'مراكز' } },
  en: { app: { title: 'Clingrove' }, menu: { all: 'All', admin: 'Admin', centers: 'Centers' } },
};

describe('ClgShell', () => {
  beforeEach(() => {
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            ar: { ...SHARED_TRANSLATIONS.ar, ...menuTexts.ar },
            en: { ...SHARED_TRANSLATIONS.en, ...menuTexts.en },
          },
          translocoConfig: {
            availableLangs: ['ar', 'en'],
            defaultLang: 'ar',
            reRenderOnLangChange: true,
          },
          preloadLangs: true,
        }),
      ],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
  });

  afterEach(() => {
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    TestBed.inject(ToastService).clear();
  });

  async function render(roles: string[] = []) {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.roles.set(roles);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const shell = el.querySelector('clg-shell') as HTMLElement;
    const items = () =>
      Array.from(el.querySelectorAll('[data-testid="menu-item"]')).map(
        (i) => i.textContent?.trim().split(/\s+/)[0],
      );
    return { fixture, el, shell, items };
  }

  it('starts right to left in Arabic and switches to left to right in English', async () => {
    const { fixture, el, shell } = await render();
    expect(shell.getAttribute('dir')).toBe('rtl');
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('كلينغروف');

    el.querySelector<HTMLButtonElement>('[data-testid="language"]')?.click();
    await fixture.whenStable();
    expect(shell.getAttribute('dir')).toBe('ltr');
    expect(shell.getAttribute('lang')).toBe('en');
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Clingrove');

    el.querySelector<HTMLButtonElement>('[data-testid="language"]')?.click();
    await fixture.whenStable();
    expect(shell.getAttribute('dir')).toBe('rtl');
  });

  it('shows the logo (horizontal and icon) in the header, never mirrored', async () => {
    const { el } = await render();
    const logos = Array.from(el.querySelectorAll('[data-testid="shell-brand"] clg-logo'));
    expect(logos.map((l) => l.getAttribute('data-variant'))).toEqual(['horizontal', 'icon']);
    expect(logos.every((l) => l.getAttribute('dir') === 'ltr')).toBeTrue();
    expect(el.querySelector('[data-testid="shell-product-label"]')).toBeNull();
  });

  it('hides menu items the user lacks the role for', async () => {
    const { items } = await render([]);
    expect(items()).toEqual(['الكل']);
  });

  it('shows items for any one of their roles', async () => {
    const { fixture, items } = await render(['CENTER_ADMIN']);
    expect(items()).toEqual(['الكل', 'مراكز']);

    fixture.componentInstance.roles.set(['ORG_ADMIN']);
    await fixture.whenStable();
    expect(items()).toEqual(['الكل', 'إدارة', 'مراكز']);
  });

  it('renders disabled placeholders as non-links', async () => {
    const { el } = await render(['ORG_ADMIN']);
    const disabled = el.querySelector('[aria-disabled="true"]');
    expect(disabled?.tagName).toBe('SPAN');
    expect(disabled?.textContent).toContain('مراكز');
    expect(el.querySelectorAll('a[data-testid="menu-item"]').length).toBe(2);
  });

  it('shows toasts, with the correlationId for server errors', async () => {
    const { fixture, el } = await render();
    TestBed.inject(ToastService).error({
      messageKey: 'common.errors.server',
      correlationId: 'corr-9',
    });
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="toast-message"]')?.textContent?.trim()).toBe(
      'حدث خطأ غير متوقع في الخادم. حاول مرة أخرى لاحقًا.',
    );
    expect(el.querySelector('[data-testid="toast-correlation"]')?.textContent).toContain('corr-9');
  });
});
