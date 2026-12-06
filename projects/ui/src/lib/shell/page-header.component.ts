import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * Top of a page inside the shell, styled as the brand "lower third" (portfolio p.12-13):
 * a gold edge at the start side, a small eyebrow, the page title (Fraunces, IBM Plex Sans Arabic
 * in Arabic) and an actions slot at the end: `<button clgPageHeaderActions ...>`.
 * Default projected content (e.g. a one-line description) goes under the title.
 */
@Component({
  selector: 'clg-page-header',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <header
      class="flex flex-wrap items-end justify-between gap-4 border-s-4 border-gold-400 ps-4"
      data-testid="page-header"
    >
      <div class="flex min-w-0 flex-col gap-1">
        @if (eyebrowKey(); as eyebrow) {
          <p
            class="text-xs font-semibold tracking-[0.2em] text-grove-700 uppercase"
            data-testid="page-header-eyebrow"
          >
            {{ eyebrow | transloco }}
          </p>
        }
        <h2 class="text-2xl leading-tight md:text-3xl" data-testid="page-header-title">
          {{ titleKey() | transloco }}
        </h2>
        <ng-content />
      </div>
      <div class="flex flex-wrap items-center gap-2 empty:hidden" data-testid="page-header-actions">
        <ng-content select="[clgPageHeaderActions]" />
      </div>
    </header>
  `,
})
export class ClgPageHeader {
  /** Translation key of the page title. */
  readonly titleKey = input.required<string>();
  /** Optional translation key of the small label above the title (section or product). */
  readonly eyebrowKey = input<string>();
}
