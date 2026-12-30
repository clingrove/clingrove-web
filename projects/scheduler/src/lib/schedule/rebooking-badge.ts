import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { WarningIcon } from './warning-icon';

/** An appointment that needs rebooking: amber all over, the color of what needs action. */
export const REBOOKING_CARD = 'rounded-md border border-amber-600 bg-amber-50 text-amber-800';

/** "Needs rebooking" on an appointment: an icon and the text, so it does not depend on color. */
@Component({
  selector: 'clg-rebooking-badge',
  imports: [TranslocoPipe, WarningIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'shrink-0 items-center gap-1 text-xs leading-4 font-semibold whitespace-nowrap text-amber-800',
    // The strip goes over the padding of its card on both sides: from edge to edge.
    '[class]':
      "strip() ? 'flex -mx-2 w-[calc(100%+1rem)] border-t border-amber-600/50 px-2' : 'inline-flex w-fit rounded-sm bg-amber-50 px-1 ring-1 ring-amber-600 ring-inset'",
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
