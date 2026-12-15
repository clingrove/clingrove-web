import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@clingrove/auth';

import { App } from './app';
import { translocoTesting } from './testing';

describe('App', () => {
  const roles = signal<string[]>(['SUPER_USER']);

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

  it('renders the shell with the user, the role menu and the language switch in the account menu', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="user-name"]')?.textContent?.trim()).toBe('Org Admin A');
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('منصة كلينغروف');
    const items = Array.from(el.querySelectorAll('[data-testid="menu-item"]'));
    expect(items.map((i) => i.textContent?.trim())).toEqual(['المؤسسات']);
    expect(items[0].getAttribute('href')).toBe('/organizations');

    // Signed in, the language switch is in the account menu (opened in the CDK overlay).
    expect(el.querySelector('[data-testid="language"]')).toBeNull();
    el.querySelector<HTMLButtonElement>('[data-testid="user-menu-trigger"]')?.click();
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>('[data-testid="language-en"]')?.click();
    await fixture.whenStable();
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Clingrove Platform');
    expect(el.querySelector('clg-shell')?.getAttribute('dir')).toBe('ltr');
  });
});
