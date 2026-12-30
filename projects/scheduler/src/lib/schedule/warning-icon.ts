import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The warning sign of "Needs rebooking". Decorative: the text always stands beside it. Size it with a class. */
@Component({
  selector: 'clg-warning-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block shrink-0', 'aria-hidden': 'true' },
  template: `
    <svg class="size-full" viewBox="0 0 20 20" fill="currentColor">
      <path
        fill-rule="evenodd"
        d="M8.5 2.6a1.75 1.75 0 0 1 3 0l6.8 11.8a1.75 1.75 0 0 1-1.5 2.6H3.2a1.75 1.75 0 0 1-1.5-2.6L8.5 2.6ZM10 6.5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6.5Zm0 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
        clip-rule="evenodd"
      />
    </svg>
  `,
})
export class WarningIcon {}
