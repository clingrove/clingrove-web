import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { IntakeFrame } from './intake-frame';
import { DeskReason } from './intake.store';

/** "Ask the desk" message (LLD-PAT-02 §5): invalid / old QR, expired session or limit reached. */
@Component({
  selector: 'app-ask-desk',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="flex flex-col items-center gap-3 rounded-lg border border-gold-300 bg-surface px-6 py-8 text-center shadow-sm"
      role="alert"
      data-testid="ask-desk"
      [attr.data-reason]="reason()"
    >
      <span
        class="flex size-14 items-center justify-center rounded-full bg-gold-50 text-gold-700"
        aria-hidden="true"
      >
        <svg class="size-7" viewBox="0 0 20 20" fill="currentColor">
          <path
            fill-rule="evenodd"
            d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
            clip-rule="evenodd"
          />
        </svg>
      </span>
      <h1 class="font-display text-2xl text-forest-800">{{ 'intake.desk.title' | transloco }}</h1>
      <p class="text-ink-800">{{ 'intake.desk.' + reason() | transloco }}</p>
    </div>
  `,
})
export class AskDesk {
  readonly reason = input<DeskReason>('token');
}

/** The page for a link without a center token. */
@Component({
  selector: 'app-ask-desk-page',
  imports: [IntakeFrame, AskDesk],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-intake-frame><app-ask-desk reason="token" /></app-intake-frame>`,
})
export class AskDeskPage {}
