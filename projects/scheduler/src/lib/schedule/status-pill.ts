import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { AppointmentStatus } from '../data/scheduler.models';

/**
 * A status worth a look on an appointment (arrived; booked is the usual one and is not marked), as
 * a small pill around its text. The parent gives the text and, with a class, the colors: the
 * accent of the specialty. One line of 16px, to fit the shortest card.
 */
@Component({
  selector: 'clg-status-pill',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 text-[0.6875rem] leading-4 font-semibold whitespace-nowrap',
    '[attr.data-status]': 'status()',
  },
  template: `
    @if (status() === 'ARRIVED') {
      <svg
        class="size-2.5 shrink-0"
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path d="m2.5 6.5 2.5 2.5 4.5-5.5" stroke-width="2" />
      </svg>
    }
    <ng-content />
  `,
})
export class StatusPill {
  readonly status = input.required<AppointmentStatus>();
}
