import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgLogo } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

/** Phone page frame: logo, language switch (Arabic default, English) and the content. */
@Component({
  selector: 'app-intake-frame',
  imports: [TranslocoPipe, ClgButton, ClgLogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-screen flex-col bg-paper text-ink-900' },
  template: `
    <header class="flex items-center justify-between border-b border-ink-200 bg-surface px-4 py-3">
      <span class="block h-9">
        <clg-logo class="h-full" variant="icon" [decorative]="true" />
      </span>
      <button
        clgButton
        class="min-h-11"
        variant="ghost"
        type="button"
        data-testid="language"
        (click)="language.toggle()"
      >
        {{ 'common.language.switch' | transloco }}
      </button>
    </header>
    <!-- Phone page: every control is at least 44px tall, and fields use 16px text so iOS does
         not zoom in when one is focused. -->
    <main
      class="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-6 [&_button]:min-h-11 [&_input:not([type=checkbox])]:min-h-11 [&_input]:text-base [&_select]:min-h-11 [&_select]:text-base"
    >
      <ng-content />
    </main>
  `,
})
export class IntakeFrame {
  protected readonly language = inject(LanguageService);
}
