import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * Centered "nothing here" message; projected content (e.g. a create button) goes below.
 * An optional icon goes above the title: `<svg clgEmptyStateIcon ...>`.
 */
@Component({
  selector: 'clg-empty-state',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-ink-300 bg-surface px-6 py-10 text-center"
      data-testid="empty-state"
    >
      <ng-content select="[clgEmptyStateIcon]" />
      <p class="font-medium text-ink-800">{{ titleKey() | transloco }}</p>
      @if (messageKey()) {
        <p class="text-sm text-ink-600">{{ messageKey() | transloco }}</p>
      }
      <ng-content />
    </div>
  `,
})
export class ClgEmptyState {
  readonly titleKey = input('common.empty.title');
  readonly messageKey = input<string>();
}
