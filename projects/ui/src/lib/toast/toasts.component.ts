import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ToastService } from './toast.service';

/** Renders the ToastService queue at the bottom end corner. Placed once, in the shell. */
@Component({
  selector: 'clg-toasts',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="pointer-events-none fixed bottom-4 end-4 z-50 flex w-full max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      @for (toast of toasts.toasts(); track toast.id) {
        <div
          class="pointer-events-auto flex items-start gap-3 rounded-md border px-4 py-3 text-sm shadow"
          [class]="classes[toast.kind]"
          [attr.role]="toast.kind === 'error' ? 'alert' : 'status'"
          data-testid="toast"
        >
          <div class="flex-1">
            <p data-testid="toast-message">
              {{ toast.text ?? (toast.messageKey ?? '' | transloco) }}
            </p>
            @if (toast.correlationId) {
              <p class="mt-1 text-xs opacity-80" data-testid="toast-correlation">
                {{ 'common.errors.correlationId' | transloco }}:
                <span class="font-mono" dir="ltr">{{ toast.correlationId }}</span>
              </p>
            }
          </div>
          <button
            type="button"
            class="-my-2.5 ms-2 -me-2 min-h-10 min-w-10 shrink-0 opacity-70 dense:my-0 dense:me-0 dense:min-h-0 dense:min-w-0 hover:opacity-100"
            [attr.aria-label]="'common.actions.close' | transloco"
            (click)="toasts.dismiss(toast.id)"
          >
            ×
          </button>
        </div>
      }
    </div>
  `,
})
export class ClgToasts {
  protected readonly toasts = inject(ToastService);
  protected readonly classes = {
    info: 'border-ink-300 bg-surface text-ink-800',
    success: 'border-grove-600 bg-grove-50 text-grove-900',
    error: 'border-danger-600 bg-danger-50 text-danger-800',
  } as const;
}
