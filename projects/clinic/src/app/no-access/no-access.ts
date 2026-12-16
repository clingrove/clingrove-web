import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ClgButton, ClgEmptyState, ClgPageHeader } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

/** Shown to signed-in users without the role a page needs (the shell keeps the logout button). */
@Component({
  selector: 'app-no-access',
  imports: [TranslocoPipe, RouterLink, ClgButton, ClgEmptyState, ClgPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="app.subtitle" titleKey="app.noAccess.title" />
      <clg-empty-state titleKey="app.noAccess.message" data-testid="no-access">
        <svg
          clgEmptyStateIcon
          class="mb-1 size-10 text-ink-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M16.5 10.5V7.5a4.5 4.5 0 1 0-9 0v3M5.25 10.5h13.5a1.5 1.5 0 0 1 1.5 1.5v7.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V12a1.5 1.5 0 0 1 1.5-1.5ZM12 14.25v2.25"
          />
        </svg>
        <a clgButton class="mt-2" variant="secondary" routerLink="/" data-testid="go-home">
          {{ 'app.noAccess.home' | transloco }}
        </a>
      </clg-empty-state>
    </section>
  `,
})
export class NoAccess {}
