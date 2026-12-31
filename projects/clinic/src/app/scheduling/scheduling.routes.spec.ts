import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '@clingrove/auth';
import { LanguageService } from '@clingrove/i18n';

import ar from '../../../public/assets/i18n/ar.json';
import en from '../../../public/assets/i18n/en.json';
import { routes } from '../app.routes';
import { SCHEDULER_ENABLED } from '../clinic-config';
import { CENTER_ADMIN, DOCTOR, ORG_ADMIN, RECEPTIONIST } from '../menu';
import { translocoTesting } from '../testing';

describe('/scheduling', () => {
  let harness: RouterTestingHarness;
  let login: jasmine.Spy;

  async function open(
    url: string,
    roles: string[],
    { enabled = true, signedIn = true, centerIds = [] as string[] } = {},
  ) {
    login = jasmine.createSpy('login');
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SCHEDULER_ENABLED, useValue: enabled },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: signal(signedIn),
            user: signal({ id: 'user-1', fullName: 'User' }),
            roles: signal(roles),
            centerIds: signal(centerIds),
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
    '/scheduling/appointments': [RECEPTIONIST, DOCTOR],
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

  it('an org admin who is also a doctor opens the appointments list as a doctor', async () => {
    const url = '/scheduling/appointments';
    expect(await open(url, [ORG_ADMIN, DOCTOR])).toBe(url);
  });

  it('the appointments list keeps nothing in the URL', async () => {
    await open('/scheduling/appointments', [RECEPTIONIST], { centerIds: ['c1'] });
    expect(TestBed.inject(Router).url).toBe('/scheduling/appointments');
  });

  it('the configuration page offers the active centers of the organization', async () => {
    await open('/scheduling/configuration', [ORG_ADMIN]);
    const request = TestBed.inject(HttpTestingController).expectOne(
      (r) => r.url === '/api/v1/admin/centers' && r.params.get('active') === 'true',
    );
    const centers = [
      { id: 'c1', nameAr: 'مركز المعادي', nameEn: 'Maadi' },
      { id: 'c2', nameAr: 'مركز الدقي', nameEn: 'Dokki' },
    ];
    request.flush({ content: centers, totalPages: 1 });
    await harness.fixture.whenStable();
    const options = harness.routeNativeElement?.querySelectorAll('option') ?? [];
    expect([...options].map((o) => o.textContent?.trim())).toEqual([
      'اختر…',
      'مركز المعادي',
      'مركز الدقي',
    ]);
  });

  for (const role of [RECEPTIONIST, DOCTOR]) {
    it(`${role}: the schedule page offers their own centers, not the admin list`, async () => {
      await open('/scheduling/schedule', [role], { centerIds: ['c1', 'c2'] });
      const options = harness.routeNativeElement?.querySelectorAll('option') ?? [];
      expect([...options].map((o) => o.textContent?.trim())).toEqual([
        'اختر…',
        'مركز 1 · c1',
        'مركز 2 · c2',
      ]);
      TestBed.inject(HttpTestingController).expectNone((r) => r.url === '/api/v1/admin/centers');
    });
  }

  it('the schedule page keeps its preferences under the ID of the user', async () => {
    const key = 'clingrove.schedule.user-1';
    localStorage.removeItem(key);
    await open('/scheduling/schedule', [ORG_ADMIN]);
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url === '/api/v1/admin/centers')
      .flush({
        content: [
          { id: 'c1', nameAr: 'مركز المعادي', nameEn: 'Maadi' },
          { id: 'c2', nameAr: 'مركز الدقي', nameEn: 'Dokki' },
        ],
        totalPages: 1,
      });
    await harness.fixture.whenStable();
    const picker = harness.routeNativeElement?.querySelector('select') as HTMLSelectElement;
    picker.value = 'c2';
    picker.dispatchEvent(new Event('change'));
    const stored = localStorage.getItem(key);
    localStorage.removeItem(key);
    expect(JSON.parse(stored ?? '{}').centerId).toBe('c2');
  });

  it('the scheduling pages have the same texts in Arabic and English', () => {
    const keys = (value: object, prefix = ''): string[] =>
      Object.entries(value).flatMap(([key, item]) =>
        typeof item === 'object' ? keys(item, `${prefix}${key}.`) : [prefix + key],
      );
    expect(keys(ar.scheduler)).toEqual(keys(en.scheduler));
  });

  const titles: Record<string, { ar: string; en: string }> = {
    '/scheduling/schedule': { ar: 'جدول المواعيد', en: 'Schedule' },
    '/scheduling/appointments': { ar: 'قائمة المواعيد', en: 'Appointments' },
    '/scheduling/configuration': { ar: 'إعدادات الجدولة', en: 'Scheduling configuration' },
  };

  for (const [url, text] of Object.entries(titles)) {
    it(`${url} has an Arabic and an English title`, async () => {
      await open(url, access[url]);
      expect(title()).toBe(text.ar);
      TestBed.inject(LanguageService).use('en', false);
      await harness.fixture.whenStable();
      expect(title()).toBe(text.en);
    });
  }
});
