import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Placeholder start page inside the shell. */
@Component({
  selector: 'app-home',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-3xl flex-col gap-4">
      <h2 class="text-2xl font-semibold text-slate-800">{{ 'app.subtitle' | transloco }}</h2>
      <p class="border-s-4 border-teal-600 ps-3 text-start text-sm text-slate-500">
        {{ 'app.direction' | transloco }}
      </p>
    </section>
  `,
})
export class Home {}
