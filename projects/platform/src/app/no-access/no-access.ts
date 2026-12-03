import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ClgUserMenu } from '@clingrove/auth';
import { TranslocoPipe } from '@jsverse/transloco';

/** Shown to signed-in users without the SUPER_USER role. */
@Component({
  selector: 'app-no-access',
  imports: [TranslocoPipe, ClgUserMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 px-6 py-12">
      <header class="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <h1 class="text-3xl font-bold text-teal-800">{{ 'app.title' | transloco }}</h1>
        <clg-user-menu class="ms-auto" />
      </header>
      <h2 class="text-xl font-semibold text-slate-800">{{ 'app.noAccess.title' | transloco }}</h2>
      <p class="text-slate-700">{{ 'app.noAccess.message' | transloco }}</p>
    </main>
  `,
})
export class NoAccess {}
