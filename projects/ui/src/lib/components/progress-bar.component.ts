import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Thin progress bar: `value` 0–100, or indeterminate (moving) when no value is given. */
@Component({
  selector: 'clg-progress-bar',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="relative h-1 w-full overflow-hidden rounded bg-forest-100"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      [attr.aria-valuenow]="clamped()"
      [attr.aria-label]="'common.loading' | transloco"
    >
      @if (clamped() === null) {
        <div class="absolute inset-y-0 w-1/3 animate-pulse rounded bg-grove-600 start-0"></div>
      } @else {
        <div
          class="absolute inset-y-0 start-0 rounded bg-grove-600 transition-[width]"
          [style.width.%]="clamped()"
        ></div>
      }
    </div>
  `,
})
export class ClgProgressBar {
  readonly value = input<number | null>(null);
  protected readonly clamped = computed(() => {
    const value = this.value();
    return value === null ? null : Math.min(100, Math.max(0, value));
  });
}
