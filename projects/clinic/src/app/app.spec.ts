import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@clingrove/auth';

import { App } from './app';
import { translocoTesting } from './testing';

describe('App', () => {
  const roles = signal<string[]>(['ORG_ADMIN']);

  beforeEach(() => {
    localStorage.removeItem('clingrove.lang');
    TestBed.configureTestingModule({
      imports: [App, translocoTesting()],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: signal(true),
            user: signal({ fullName: 'Org Admin A' }),
            roles,
            logout: jasmine.createSpy(),
          },
        },
      ],
    });
  });

  afterEach(() => localStorage.removeItem('clingrove.lang'));

  it('renders the shell with the user, the role menu and the language switch', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="user-name"]')?.textContent?.trim()).toBe('Org Admin A');
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('كلينغروف');
    const items = Array.from(el.querySelectorAll('[data-testid="menu-item"]'));
    expect(items.map((i) => i.firstChild?.textContent?.trim())).toEqual([
      'ملف المؤسسة',
      'التخصصات',
      'المراكز',
      'الأطباء',
      'الموظفون',
      'جهات الدفع',
      'مصادر الإحالة',
      'رمز تسجيل الحضور',
    ]);
    expect(items.some((i) => i.getAttribute('aria-disabled') === 'true')).toBeFalse();

    el.querySelector<HTMLButtonElement>('[data-testid="language"]')?.click();
    await fixture.whenStable();
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Clingrove');
    expect(el.querySelector('clg-shell')?.getAttribute('dir')).toBe('ltr');
  });
});
