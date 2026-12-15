import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * success = active / done (grove), warning = needs attention soon (gold), danger = expired /
 * failed, info = in progress (white pill, forest dot), neutral = inactive / disabled (ink, default).
 * Every tone has a coloured dot, so badges in a column can be told apart at a glance.
 */
export type ClgBadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const BASE =
  'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ' +
  "before:size-1.5 before:shrink-0 before:rounded-full before:content-['']";

export const CLG_BADGE_TONES: Record<ClgBadgeTone, string> = {
  success: 'border-grove-200 bg-grove-50 text-grove-800 before:bg-grove-600',
  warning: 'border-gold-300 bg-gold-50 text-gold-900 before:bg-gold-600',
  danger: 'border-danger-100 bg-danger-50 text-danger-800 before:bg-danger-600',
  info: 'border-forest-200 bg-surface text-forest-800 before:bg-forest-500',
  neutral: 'border-ink-200 bg-ink-50 text-ink-700 before:bg-ink-400',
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
