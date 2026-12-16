import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * A message box about the whole page, step or row (not one field), e.g. "Choose at least one
 * specialty" or a server error. Announced to screen readers when it appears.
 * `<clg-alert data-testid="step-error">{{ message }}</clg-alert>`
 * `tone="success"` is the green, polite twin for a done action ("QR rotated").
 * `tone="warning"` is an amber, static note about a consequence ("the record becomes read only"):
 * shown from the start, so it is a note, not announced.
 */
@Component({
  selector: 'clg-alert',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <p
      class="flex items-start gap-2 rounded-md border px-3 py-2 text-sm"
      [class]="
        tone() === 'success'
          ? 'border-forest-200 bg-forest-50 text-forest-800'
          : tone() === 'warning'
            ? 'border-gold-300 bg-gold-50 text-gold-800'
            : 'border-danger-100 bg-danger-50 text-danger-700'
      "
      [attr.role]="tone() === 'success' ? 'status' : tone() === 'warning' ? 'note' : 'alert'"
    >
      <svg
        class="mt-0.5 size-4 shrink-0"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        @if (tone() === 'success') {
          <path
            fill-rule="evenodd"
            d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
            clip-rule="evenodd"
          />
        } @else if (tone() === 'warning') {
          <path
            fill-rule="evenodd"
            d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
            clip-rule="evenodd"
          />
        } @else {
          <path
            fill-rule="evenodd"
            d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
            clip-rule="evenodd"
          />
        }
      </svg>
      <span><ng-content /></span>
    </p>
  `,
})
export class ClgAlert {
  readonly tone = input<'danger' | 'success' | 'warning'>('danger');
}
