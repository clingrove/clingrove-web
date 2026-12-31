import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '@clingrove/auth';
import { LanguageService } from '@clingrove/i18n';

import { App } from './app';
import { SCHEDULER_ENABLED } from './clinic-config';
import { CENTER_ADMIN, DOCTOR, ORG_ADMIN, RECEPTIONIST } from './menu';
import { translocoTesting } from './testing';

@Component({ template: '' })
class Blank {}

const SCHEDULE = '/scheduling/schedule';
const APPOINTMENTS = '/scheduling/appointments';
const CONFIGURATION = '/scheduling/configuration';

describe('Scheduling section of the side menu', () => {
  beforeEach(() => localStorage.removeItem('clingrove.lang'));
  afterEach(() => localStorage.removeItem('clingrove.lang'));

  async function render(roles: string[], enabled = true) {
    TestBed.configureTestingModule({
      imports: [App, translocoTesting()],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: '**', component: Blank }]),
        { provide: SCHEDULER_ENABLED, useValue: enabled },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: signal(true),
            user: signal({ fullName: 'User' }),
            roles: signal(roles),
            logout: jasmine.createSpy('logout'),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const links = () => [...el.querySelectorAll<HTMLAnchorElement>('a[data-testid="menu-item"]')];
    const headings = () =>
      [...el.querySelectorAll('[data-testid="menu-group"]')].map((h) => h.textContent?.trim());
    /** The section's list, found by its heading as a screen reader names it. */
    const section = (name: string) => {
      const heading = [...el.querySelectorAll('[data-testid="menu-group"]')].find(
        (h) => h.textContent?.trim() === name,
      );
      return heading ? el.querySelector(`ul[aria-labelledby="${heading.id}"]`) : null;
    };
    const hrefs = () => links().map((a) => a.getAttribute('href') ?? '');
    return {
      fixture,
      el,
      links,
      headings,
      section,
      hrefs,
      scheduling: () => hrefs().filter((href) => href.startsWith('/scheduling')),
    };
  }

  const perRole: [string, string[]][] = [
    [RECEPTIONIST, [SCHEDULE, APPOINTMENTS]],
    [DOCTOR, [SCHEDULE, APPOINTMENTS]],
    [ORG_ADMIN, [SCHEDULE, CONFIGURATION]],
    [CENTER_ADMIN, []],
  ];
  for (const [role, expected] of perRole) {
    it(`${role} sees ${expected.length} item(s)`, async () => {
      const m = await render([role]);
      expect(m.scheduling()).toEqual(expected);
      // No item left: no heading either.
      expect(m.headings().includes('المواعيد')).toBe(expected.length > 0);
    });
  }

  it('a user with two roles sees each item once, right after the Patients section', async () => {
    const m = await render([RECEPTIONIST, ORG_ADMIN]);
    expect(m.hrefs().slice(0, 5)).toEqual([
      '/patients',
      '/patients/check-in-qr',
      SCHEDULE,
      APPOINTMENTS,
      CONFIGURATION,
    ]);
    expect(m.scheduling()).toEqual([SCHEDULE, APPOINTMENTS, CONFIGURATION]);
    expect(m.headings().slice(0, 2)).toEqual(['الاستقبال', 'المواعيد']);
  });

  it('flag off: no section and no items, the rest of the menu stays', async () => {
    const m = await render([RECEPTIONIST, DOCTOR, ORG_ADMIN], false);
    expect(m.scheduling()).toEqual([]);
    expect(m.headings()).not.toContain('المواعيد');
    expect(m.hrefs()).toContain('/patients');
    expect(m.hrefs()).toContain('/admin/profile');
  });

  it('an org admin has no Appointments item; one who is also a doctor has it', async () => {
    expect((await render([ORG_ADMIN])).scheduling()).not.toContain(APPOINTMENTS);
    TestBed.resetTestingModule();
    expect((await render([ORG_ADMIN, DOCTOR])).scheduling()).toEqual([
      SCHEDULE,
      APPOINTMENTS,
      CONFIGURATION,
    ]);
  });

  for (const url of [SCHEDULE, APPOINTMENTS, CONFIGURATION]) {
    it(`marks only ${url} as the current page`, async () => {
      const m = await render([ORG_ADMIN, DOCTOR]);
      await TestBed.inject(Router).navigateByUrl(url);
      await m.fixture.whenStable();
      const current = m.links().filter((a) => a.getAttribute('aria-current') === 'page');
      expect(current.map((a) => a.getAttribute('href'))).toEqual([url]);
    });
  }

  it('reads in Arabic (RTL) and English (LTR), with the heading naming the list', async () => {
    const m = await render([ORG_ADMIN, RECEPTIONIST]);
    const labels = (name: string) =>
      [...(m.section(name)?.querySelectorAll('[data-testid="menu-label"]') ?? [])].map((l) =>
        l.textContent?.trim(),
      );
    const dir = () => m.el.querySelector('clg-shell')?.getAttribute('dir');

    expect(dir()).toBe('rtl');
    expect(labels('المواعيد')).toEqual(['جدول المواعيد', 'قائمة المواعيد', 'إعدادات الجدول']);

    TestBed.inject(LanguageService).use('en', false);
    await m.fixture.whenStable();
    expect(dir()).toBe('ltr');
    expect(labels('Scheduling')).toEqual(['Schedule', 'Appointments', 'Configuration']);
  });
});
