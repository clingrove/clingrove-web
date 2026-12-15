import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * A titled card that groups part of a page or form: a tinted header strip with the title, an
 * optional count pill and actions at the end (`<button clgSectionCardActions ...>`), then the
 * body with even padding. Grid classes (`xl:col-span-2`) go on `<clg-section-card>` itself.
 */
@Component({
  selector: 'clg-section-card',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section class="rounded-lg border border-ink-200 bg-surface shadow-sm">
      <header
        class="flex min-h-12 flex-wrap items-center gap-2 rounded-t-lg border-b border-ink-200 bg-ink-50 px-4 py-1.5 md:px-6"
      >
        <h3 class="text-base leading-snug" data-testid="section-card-title">
          {{ titleKey() | transloco: titleParams() }}
        </h3>
        @if (count()) {
          <span
            class="rounded-full bg-forest-50 px-2.5 py-0.5 text-xs font-semibold text-forest-700"
            aria-hidden="true"
            data-testid="section-card-count"
            >{{ count() }}</span
          >
        }
        <div class="ms-auto flex items-center gap-2 empty:hidden">
          <ng-content select="[clgSectionCardActions]" />
        </div>
      </header>
      <div class="flex flex-col gap-4 p-4 md:p-6">
        <ng-content />
      </div>
    </section>
  `,
})
export class ClgSectionCard {
  /** Translation key of the card title. */
  readonly titleKey = input.required<string>();
  /** Parameters of the title, e.g. `{ n: 2 }` for "Center {{n}}". */
  readonly titleParams = input<Record<string, unknown>>({});
  /** A number shown next to the title (e.g. how many items are selected); hidden when 0. */
  readonly count = input<number>();
}
