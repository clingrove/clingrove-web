import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Shown to signed-in users without the role a page needs (the shell keeps the logout button). */
@Component({
  selector: 'app-no-access',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-3xl flex-col gap-4">
      <h2 class="text-xl font-semibold text-slate-800">{{ 'app.noAccess.title' | transloco }}</h2>
      <p class="text-slate-700">{{ 'app.noAccess.message' | transloco }}</p>
    </section>
  `,
})
export class NoAccess {}
