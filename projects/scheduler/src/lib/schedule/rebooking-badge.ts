import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** "Needs rebooking" on an appointment: an icon and the text, so it does not depend on color. */
@Component({
  selector: 'clg-rebooking-badge',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-flex w-fit shrink-0 items-center gap-1 rounded-sm bg-gold-50 px-1 text-xs leading-4 font-semibold whitespace-nowrap text-gold-900',
  },
  template: `
    <svg class="size-3 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path
        fill-rule="evenodd"
        d="M8.5 2.6a1.75 1.75 0 0 1 3 0l6.8 11.8a1.75 1.75 0 0 1-1.5 2.6H3.2a1.75 1.75 0 0 1-1.5-2.6L8.5 2.6ZM10 6.5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6.5Zm0 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
        clip-rule="evenodd"
      />
    </svg>
    <span>{{ 'scheduler.schedule.rebooking.badge' | transloco }}</span>
  `,
})
export class RebookingBadge {}
