import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ClgEmptyState, ClgPageHeader } from '@clingrove/ui';

/** Placeholder of the schedule page. */
@Component({
  selector: 'clg-schedule-page',
  imports: [ClgEmptyState, ClgPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header titleKey="scheduler.schedule.title" />
      <clg-empty-state />
    </section>
  `,
})
export class SchedulePage {}
