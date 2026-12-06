import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ClgPageHeader } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

/** Placeholder start page inside the shell. */
@Component({
  selector: 'app-home',
  imports: [TranslocoPipe, ClgPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-5xl flex-col gap-6">
      <clg-page-header eyebrowKey="app.title" titleKey="app.subtitle">
        <p class="text-sm text-ink-600">{{ 'app.direction' | transloco }}</p>
      </clg-page-header>
    </section>
  `,
})
export class Home {}
