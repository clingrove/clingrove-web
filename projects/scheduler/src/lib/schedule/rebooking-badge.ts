import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { WarningIcon } from './warning-icon';

/** Edge of an appointment that needs rebooking; its start edge keeps the specialty's color. */
export const REBOOKING_EDGE = 'border-y-gold-700 border-e-gold-700 ring-1 ring-gold-700';

/** "Needs rebooking" on an appointment: an icon and the text, so it does not depend on color. */
@Component({
  selector: 'clg-rebooking-badge',
  imports: [TranslocoPipe, WarningIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'shrink-0 items-center gap-1 bg-gold-400 text-xs leading-4 font-semibold whitespace-nowrap text-forest-900',
    '[class]': "strip() ? 'flex -mx-1.5 px-1.5' : 'inline-flex w-fit rounded-sm px-1'",
  },
  template: `
    <clg-warning-icon class="size-3" />
    <span>{{ 'scheduler.schedule.rebooking.badge' | transloco }}</span>
  `,
})
export class RebookingBadge {
  /** A line of its own over the full width of the card, instead of a badge beside other text. */
  readonly strip = input(false, { transform: booleanAttribute });
}
