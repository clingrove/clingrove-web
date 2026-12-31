import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@clingrove/auth';
import { TranslocoService } from '@jsverse/transloco';

import { SCHEDULER_ENABLED } from '../clinic-config';
import { DOCTOR, ORG_ADMIN, RECEPTIONIST } from '../menu';
import { translocoTesting } from '../testing';
import { Home } from './home';

async function render(roles: string[], schedulerEnabled = false) {
  TestBed.configureTestingModule({
    imports: [Home, translocoTesting()],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([]),
      { provide: SCHEDULER_ENABLED, useValue: schedulerEnabled },
      { provide: AuthService, useValue: { roles: signal(roles) } },
    ],
  });
  const fixture = TestBed.createComponent(Home);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const t = TestBed.inject(TranslocoService);
  return {
    el,
    t: (key: string) => t.translate(key),
    shortcuts: () =>
      [...el.querySelectorAll<HTMLAnchorElement>('[data-testid="shortcut"]')].map((a) =>
        a.getAttribute('href'),
      ),
  };
}

describe('Home', () => {
  it('welcomes the user and says where to start', async () => {
    const h = await render([DOCTOR]);
    expect(h.el.querySelector('[data-testid="page-header-title"]')?.textContent?.trim()).toBe(
      h.t('app.home.title'),
    );
    expect(h.el.querySelector('[data-testid="home-hint"]')?.textContent?.trim()).toBe(
      h.t('app.home.hint'),
    );
    expect(h.el.textContent).not.toContain(h.t('app.direction'));
  });

  it('a doctor gets one shortcut: Patients', async () => {
    const h = await render([DOCTOR]);
    expect(h.shortcuts()).toEqual(['/patients']);
  });

  it('a receptionist gets Patients and Check-in QR, under the menu group', async () => {
    const h = await render([RECEPTIONIST]);
    expect(h.shortcuts()).toEqual(['/patients', '/patients/check-in-qr']);
    const heading = h.el.querySelector('[data-testid="shortcut-group"] h3')!;
    expect(heading.textContent?.trim()).toBe(h.t('menu.groups.frontDesk'));
    expect(h.el.querySelector(`ul[aria-labelledby="${heading.id}"]`)).not.toBeNull();
  });

  it('an Org Admin gets the admin pages, in menu order', async () => {
    const h = await render([ORG_ADMIN]);
    expect(h.shortcuts()[0]).toBe('/admin/profile');
    expect(h.shortcuts()).toContain('/admin/check-in-qr');
    expect(h.shortcuts()).not.toContain('/patients');
  });

  it('has the scheduling pages only when the scheduler is enabled', async () => {
    const h = await render([DOCTOR], true);
    expect(h.shortcuts()).toEqual([
      '/patients',
      '/scheduling/schedule',
      '/scheduling/appointments',
    ]);
  });

  it('no roles: no shortcuts', async () => {
    const h = await render([]);
    expect(h.shortcuts()).toEqual([]);
  });
});
