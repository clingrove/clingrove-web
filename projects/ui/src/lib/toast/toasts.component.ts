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
            class="ms-2 opacity-70 hover:opacity-100"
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
    info: 'border-slate-300 bg-white text-slate-800',
    success: 'border-teal-600 bg-teal-50 text-teal-900',
    error: 'border-red-600 bg-red-50 text-red-900',
  } as const;
}
