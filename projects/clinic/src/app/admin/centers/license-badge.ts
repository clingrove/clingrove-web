import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ClgBadge } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { cairoToday } from '../validators';

export type LicenseState = 'expired' | 'expiring' | 'valid';

/** Days a license counts as "expires soon". */
export const EXPIRING_DAYS = 30;

function days(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

/** Expired before today (Cairo), expiring within 30 days, or valid. */
export function licenseState(expiry: string, today: string = cairoToday()): LicenseState {
  const left = days(expiry) - days(today);
  if (left < 0) {
    return 'expired';
  }
  return left <= EXPIRING_DAYS ? 'expiring' : 'valid';
}

/** MOH license badge: danger when expired, warning (gold) when it expires within 30 days, else nothing. */
@Component({
  selector: 'app-license-badge',
  imports: [TranslocoPipe, ClgBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (state()) {
      @case ('expired') {
        <clg-badge tone="danger" data-testid="license-badge" data-state="expired">
          {{ 'admin.centers.license.expired' | transloco }}
        </clg-badge>
      }
      @case ('expiring') {
        <clg-badge tone="warning" data-testid="license-badge" data-state="expiring">
          {{ 'admin.centers.license.expiring' | transloco }}
        </clg-badge>
      }
    }
  `,
})
export class LicenseBadge {
  readonly expiry = input.required<string>();
  /** The server's flag; wins when it says expired (its clock is the authority). */
  readonly expired = input(false);
  /** Today as YYYY-MM-DD; tests pass a fixed day. */
  readonly today = input<string>(cairoToday());

  protected readonly state = computed<LicenseState>(() =>
    this.expired() ? 'expired' : licenseState(this.expiry(), this.today()),
  );
}
