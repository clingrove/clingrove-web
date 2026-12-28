import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '@clingrove/auth';
import { LanguageService } from '@clingrove/i18n';

import { routes } from '../app.routes';
import { SCHEDULER_ENABLED } from '../clinic-config';
import { CENTER_ADMIN, DOCTOR, ORG_ADMIN, RECEPTIONIST } from '../menu';
import { translocoTesting } from '../testing';

describe('/scheduling', () => {
  let harness: RouterTestingHarness;
  let login: jasmine.Spy;

  async function open(url: string, roles: string[], { enabled = true, signedIn = true } = {}) {
    login = jasmine.createSpy('login');
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter(routes),
        { provide: SCHEDULER_ENABLED, useValue: enabled },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: signal(signedIn),
            user: signal({ fullName: 'User' }),
            roles: signal(roles),
            hasRole: (role: string) => roles.includes(role),
            login,
            logout: jasmine.createSpy('logout'),
          },
        },
      ],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    return TestBed.inject(Router).url;
  }

  const title = () =>
    harness.routeNativeElement
      ?.querySelector('[data-testid="page-header-title"]')
      ?.textContent?.trim();

  const access: Record<string, string[]> = {
    '/scheduling/schedule': [RECEPTIONIST, DOCTOR, ORG_ADMIN],
    '/scheduling/configuration': [ORG_ADMIN],
  };

  for (const [url, allowed] of Object.entries(access)) {
    for (const role of [RECEPTIONIST, DOCTOR, ORG_ADMIN, CENTER_ADMIN]) {
      const ok = allowed.includes(role);
      it(`${role} ${ok ? 'opens' : 'has no access to'} ${url}`, async () => {
        expect(await open(url, [role])).toBe(ok ? url : '/no-access');
      });
    }

    it(`signed out, ${url} starts the login and comes back to it`, async () => {
      await open(url, [], { signedIn: false });
      expect(login).toHaveBeenCalledOnceWith(url);
    });

    it(`flag off: ${url} does not match and goes to the start page`, async () => {
      expect(await open(url, [ORG_ADMIN], { enabled: false })).toBe('/');
    });
  }

  const titles: Record<string, { ar: string; en: string }> = {
    '/scheduling/schedule': { ar: 'جدول المواعيد', en: 'Schedule' },
    '/scheduling/configuration': { ar: 'إعدادات الجدولة', en: 'Scheduling configuration' },
  };

  for (const [url, text] of Object.entries(titles)) {
    it(`${url} has an Arabic and an English title`, async () => {
      await open(url, [ORG_ADMIN]);
      expect(title()).toBe(text.ar);
      TestBed.inject(LanguageService).use('en', false);
      await harness.fixture.whenStable();
      expect(title()).toBe(text.en);
    });
  }
});
