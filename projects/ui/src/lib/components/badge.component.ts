import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * success = active / done (grove), warning = needs attention soon (gold), danger = expired /
 * failed, info = in progress (forest), neutral = inactive / disabled (ink, default).
 */
export type ClgBadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const BASE =
  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap';

export const CLG_BADGE_TONES: Record<ClgBadgeTone, string> = {
  success: 'border-grove-200 bg-grove-50 text-grove-800',
  warning: 'border-gold-300 bg-gold-50 text-gold-900',
  danger: 'border-danger-100 bg-danger-50 text-danger-800',
  info: 'border-forest-200 bg-forest-50 text-forest-800',
  neutral: 'border-ink-200 bg-ink-50 text-ink-700',
};

/** Small status pill: `<clg-badge tone="success">{{ 'status.active' | transloco }}</clg-badge>`. */
@Component({
  selector: 'clg-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'classes()',
    '[attr.data-tone]': 'tone()',
  },
  template: `<ng-content />`,
})
export class ClgBadge {
  readonly tone = input<ClgBadgeTone>('neutral');

  protected readonly classes = computed(() => `${BASE} ${CLG_BADGE_TONES[this.tone()]}`);
}
