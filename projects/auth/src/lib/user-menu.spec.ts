import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService, SHARED_TRANSLATIONS } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { AuthService } from './auth.service';
import { ClgUserMenu } from './user-menu';

describe('ClgUserMenu', () => {
  const logout = jasmine.createSpy('logout');

  async function render(user: { fullName: string; email?: string }) {
    TestBed.configureTestingModule({
      imports: [
        ClgUserMenu,
        TranslocoTestingModule.forRoot({
          langs: SHARED_TRANSLATIONS,
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: 'ar' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        { provide: AuthService, useValue: { user: signal(user), logout } },
      ],
    });
    const fixture = TestBed.createComponent(ClgUserMenu);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector<HTMLButtonElement>('[data-testid="user-menu-trigger"]')!;
    const open = async () => {
      trigger.click();
      await fixture.whenStable();
    };
    return { fixture, el, trigger, open };
  }

  afterEach(() => {
    localStorage.removeItem('clingrove.lang');
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  it('shows initials and the name on a labelled button that opens a menu', async () => {
    const { el, trigger, open } = await render({ fullName: 'Super Dev', email: 'su@example.com' });
    expect(el.querySelector('[data-testid="user-initials"]')?.textContent?.trim()).toBe('SD');
    expect(el.querySelector('[data-testid="user-name"]')?.textContent?.trim()).toBe('Super Dev');
    expect(trigger.textContent?.replace(/\s+/g, ' ').trim()).toBe('SD Super Dev قائمة الحساب');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    await open();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const menu = document.querySelector('[data-testid="user-menu"]')!;
    expect(menu.getAttribute('role')).toBe('menu');
    expect(menu.querySelector('[data-testid="user-email"]')?.textContent?.trim()).toBe(
      'su@example.com',
    );
  });

  it('switches the language from the menu and marks the current one', async () => {
    const { open } = await render({ fullName: 'أحمد علي' });
    TestBed.inject(LanguageService).use('ar');
    await open();
    const ar = document.querySelector('[data-testid="language-ar"]')!;
    expect(ar.getAttribute('role')).toBe('menuitemradio');
    expect(ar.getAttribute('aria-checked')).toBe('true');

    document.querySelector<HTMLButtonElement>('[data-testid="language-en"]')!.click();
    expect(TestBed.inject(LanguageService).language()).toBe('en');
  });

  it('logs out from the menu', async () => {
    const { open } = await render({ fullName: 'Super Dev' });
    await open();
    expect(document.querySelector('[data-testid="user-email"]')).toBeNull();
    document.querySelector<HTMLButtonElement>('[data-testid="logout"]')!.click();
    expect(logout).toHaveBeenCalled();
  });
});
