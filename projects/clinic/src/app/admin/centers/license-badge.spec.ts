import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';

import { translocoTesting } from '../../testing';
import { LicenseBadge, licenseState } from './license-badge';

const TODAY = '2026-12-03';

@Component({
  imports: [LicenseBadge],
  template: `<app-license-badge [expiry]="expiry()" [expired]="expired()" [today]="today" />`,
})
class Host {
  readonly expiry = signal('2027-06-01');
  readonly expired = signal(false);
  readonly today = TODAY;
}

describe('LicenseBadge', () => {
  it('licenseState: expired before today, expiring up to 30 days ahead, else valid', () => {
    expect(licenseState('2026-12-02', TODAY)).toBe('expired');
    expect(licenseState('2026-12-03', TODAY)).toBe('expiring');
    expect(licenseState('2027-01-02', TODAY)).toBe('expiring'); // 30 days
    expect(licenseState('2027-01-03', TODAY)).toBe('valid'); // 31 days
  });

  async function render(expiry: string, expired = false) {
    TestBed.configureTestingModule({
      imports: [Host, translocoTesting()],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.expiry.set(expiry);
    fixture.componentInstance.expired.set(expired);
    await fixture.whenStable();
    const badge = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="license-badge"]',
    );
    return { badge, t: (k: string) => TestBed.inject(TranslocoService).translate(k) };
  }

  it('shows "expired" as a danger badge for a past date', async () => {
    const { badge, t } = await render('2026-11-30');
    expect(badge?.getAttribute('data-state')).toBe('expired');
    expect(badge?.textContent?.trim()).toBe(t('admin.centers.license.expired'));
    expect(badge?.getAttribute('data-tone')).toBe('danger');
  });

  it('shows "expires within 30 days" as a warning badge', async () => {
    const { badge, t } = await render('2026-12-20');
    expect(badge?.getAttribute('data-state')).toBe('expiring');
    expect(badge?.getAttribute('data-tone')).toBe('warning');
    expect(badge?.textContent?.trim()).toBe(t('admin.centers.license.expiring'));
  });

  it('shows nothing for a license valid more than 30 days', async () => {
    const { badge } = await render('2027-06-01');
    expect(badge).toBeNull();
  });

  it("follows the server's expired flag", async () => {
    const { badge } = await render('2026-12-20', true);
    expect(badge?.getAttribute('data-state')).toBe('expired');
  });
});
