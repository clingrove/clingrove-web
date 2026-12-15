import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * A message box about the whole page or step (not one field), e.g. "Choose at least one
 * specialty" or a server error. Announced to screen readers when it appears.
 * `<clg-alert data-testid="step-error">{{ message }}</clg-alert>`
 */
@Component({
  selector: 'clg-alert',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <p
      class="flex items-start gap-2 rounded-md border border-danger-100 bg-danger-50 px-3 py-2 text-sm text-danger-700"
      role="alert"
    >
      <svg
        class="mt-0.5 size-4 shrink-0"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fill-rule="evenodd"
          d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
          clip-rule="evenodd"
        />
      </svg>
      <span><ng-content /></span>
    </p>
  `,
})
export class ClgAlert {}
