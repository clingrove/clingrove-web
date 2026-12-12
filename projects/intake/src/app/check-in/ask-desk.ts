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
      class="flex flex-col gap-2 rounded-md border-s-4 border-gold-500 bg-gold-50 px-4 py-4"
      role="alert"
      data-testid="ask-desk"
      [attr.data-reason]="reason()"
    >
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
