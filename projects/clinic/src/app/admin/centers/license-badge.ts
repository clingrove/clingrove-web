import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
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

/** MOH license badge: red when expired, amber when it expires within 30 days, else nothing. */
@Component({
  selector: 'app-license-badge',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (state()) {
      @case ('expired') {
        <span
          class="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800"
          data-testid="license-badge"
          data-state="expired"
        >
          {{ 'admin.centers.license.expired' | transloco }}
        </span>
      }
      @case ('expiring') {
        <span
          class="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
          data-testid="license-badge"
          data-state="expiring"
        >
          {{ 'admin.centers.license.expiring' | transloco }}
        </span>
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
