import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ClgAlert, ClgButton, WriteErrors } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { affectedCountOf } from '../data/scheduler-errors';

/** Why the last save was refused; the form keeps what the user entered. */
export type SaveProblem =
  { kind: 'stale' } | { kind: 'has-appointments'; count: number } | { kind: 'rejected' };

/** null when the error was already shown as a toast. */
export function saveProblemOf(error: unknown, writeErrors: WriteErrors): SaveProblem | null {
  if (error instanceof HttpErrorResponse && error.status === 412) {
    return { kind: 'stale' };
  }
  const count = affectedCountOf(error);
  if (count !== null) {
    return { kind: 'has-appointments', count };
  }
  return writeErrors.handle(error).onField ? { kind: 'rejected' } : null;
}

/** Save button of a settings card, with "Unsaved changes" and the answer to the last save. */
@Component({
  selector: 'clg-save-bar',
  imports: [ClgAlert, ClgButton, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // On the host: it stays in view on a long form only as a direct child of the card's content.
  host: {
    class:
      'sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-col gap-3 rounded-b-lg border-t px-4 py-3 transition-colors md:-mx-6 md:-mb-6 md:px-6',
    '[class]': "dirty() ? 'border-gold-500 bg-gold-50' : 'border-ink-200 bg-surface'",
  },
  template: `
    @if (problem(); as refused) {
      @switch (refused.kind) {
        @case ('stale') {
          <div class="flex flex-wrap items-center gap-3">
            <clg-alert class="min-w-0 flex-1 basis-72" data-testid="stale">
              {{ 'scheduler.configuration.stale.message' | transloco }}
            </clg-alert>
            <button clgButton type="button" data-testid="reload" (click)="reload.emit()">
              {{ 'scheduler.configuration.stale.reload' | transloco }}
            </button>
          </div>
        }
        @case ('has-appointments') {
          <clg-alert data-testid="has-appointments">
            {{ 'scheduler.configuration.hasAppointments' | transloco: { count: refused.count } }}
          </clg-alert>
        }
        @default {
          <clg-alert data-testid="rejected">
            {{ 'scheduler.configuration.errors.rejected' | transloco }}
          </clg-alert>
        }
      }
    }
    <div class="flex items-center justify-end gap-4">
      <p
        class="me-auto min-w-0 text-sm font-semibold text-gold-900"
        role="status"
        data-testid="unsaved"
      >
        @if (dirty()) {
          <span class="flex items-center gap-2">
            <span class="size-2.5 shrink-0 rounded-full bg-gold-500" aria-hidden="true"></span>
            {{ 'scheduler.configuration.unsaved' | transloco }}
          </span>
        }
      </p>
      <button
        clgButton
        type="button"
        class="min-h-11 min-w-28 shrink-0 md:min-h-10"
        data-testid="save"
        [variant]="dirty() ? 'primary' : 'secondary'"
        [attr.aria-disabled]="saving() ? true : null"
        (click)="save.emit()"
      >
        {{ saveKey() | transloco }}
      </button>
    </div>
  `,
})
export class SaveBar {
  /** The button says what it saves: a page has more than one. */
  readonly saveKey = input.required<string>();
  readonly problem = input.required<SaveProblem | null>();
  readonly dirty = input.required<boolean>();
  readonly saving = input.required<boolean>();
  readonly save = output<void>();
  readonly reload = output<void>();
}
