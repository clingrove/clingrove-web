import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ClgEmptyState, ClgPageHeader } from '@clingrove/ui';

/** Placeholder of the scheduling configuration page. */
@Component({
  selector: 'clg-scheduler-configuration-page',
  imports: [ClgEmptyState, ClgPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header titleKey="scheduler.configuration.title" />
      <clg-empty-state />
    </section>
  `,
})
export class ConfigurationPage {}
