import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton } from '@clingrove/ui';

/** Placeholder home page: proves translation and RTL/LTR switching. */
@Component({
  selector: 'app-home',
  imports: [TranslocoPipe, ClgButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 px-6 py-12">
      <header class="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <h1 class="text-3xl font-bold text-teal-800">{{ 'app.title' | transloco }}</h1>
        <button clgButton type="button" class="ms-auto" (click)="language.toggle()">
          {{ 'common.language.switch' | transloco }}
        </button>
      </header>
      <p class="text-lg text-slate-700">{{ 'app.subtitle' | transloco }}</p>
      <p class="border-s-4 border-teal-600 ps-3 text-start text-sm text-slate-500">
        {{ 'app.direction' | transloco }}
      </p>
    </main>
  `,
})
export class Home {
  protected readonly language = inject(LanguageService);
}
