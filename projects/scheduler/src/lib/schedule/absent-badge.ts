import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { WarningIcon } from './warning-icon';

/** Stripes over the grey of an absent doctor's time; every other grey area is plain. */
export const ABSENT_STRIPES =
  'bg-[repeating-linear-gradient(-45deg,transparent_0_6px,color-mix(in_srgb,var(--color-ink-300)_50%,transparent)_6px_12px)]';

/**
 * The fill of a time without work, by its reason: one gray for all of them, and the older gray
 * with stripes for absent.
 */
export function greyLook(reason: string | null): string {
  return reason === 'ABSENT' ? 'bg-ink-100 ' + ABSENT_STRIPES : reason ? 'bg-unavailable' : '';
}

/** "Absent" for a doctor's day: an icon and the text, so it does not depend on color. */
@Component({
  selector: 'clg-absent-badge',
  imports: [TranslocoPipe, WarningIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-flex w-fit shrink-0 items-center gap-1 rounded-sm bg-amber-50 px-1.5 text-xs leading-5 font-semibold whitespace-nowrap text-amber-800 ring-1 ring-amber-600 ring-inset',
  },
  template: `
    <clg-warning-icon class="size-3" />
    <span>{{ 'scheduler.schedule.dayView.grey.ABSENT' | transloco }}</span>
  `,
})
export class AbsentBadge {}
