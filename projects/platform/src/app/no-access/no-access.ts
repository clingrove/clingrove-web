import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ClgPageHeader } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

/** Shown to signed-in users without the SUPER_USER role (the shell keeps the logout button). */
@Component({
  selector: 'app-no-access',
  imports: [TranslocoPipe, ClgPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-3xl flex-col gap-4">
      <clg-page-header eyebrowKey="app.noAccess.productLabel" titleKey="app.noAccess.title" />
      <p class="text-ink-700">{{ 'app.noAccess.message' | transloco }}</p>
    </section>
  `,
})
export class NoAccess {}
