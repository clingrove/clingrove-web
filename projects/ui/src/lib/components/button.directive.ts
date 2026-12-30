import { Directive, computed, input } from '@angular/core';

/**
 * primary = the page's main action (forest), secondary = outlined (default), accent = a single
 * gold highlight action (use sparingly), ghost = text-only, danger = destructive actions,
 * danger-ghost = a quiet destructive action next to content (Remove on a card or a row),
 * neutral = a control of a toolbar, drawn like its list boxes (Today, previous, next),
 * warning = soft amber: opens what waits for the user, without competing with the main action.
 */
export type ClgButtonVariant =
  'primary' | 'secondary' | 'accent' | 'ghost' | 'danger' | 'danger-ghost' | 'neutral' | 'warning';

const BASE =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-md border px-4 py-2 text-sm font-semibold dense:min-h-0 dense:py-1.5 ' +
  'transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ' +
  'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

export const CLG_BUTTON_VARIANTS: Record<ClgButtonVariant, string> = {
  primary:
    'border-forest-700 bg-forest-700 text-paper hover:border-forest-800 hover:bg-forest-800 ' +
    'focus-visible:outline-forest-700',
  secondary:
    'border-forest-700 text-forest-700 hover:bg-forest-50 focus-visible:outline-forest-700',
  accent:
    'border-gold-400 bg-gold-400 text-forest-900 hover:border-gold-300 hover:bg-gold-300 ' +
    'focus-visible:outline-forest-700',
  ghost:
    'border-transparent bg-transparent text-forest-700 hover:bg-forest-50 focus-visible:outline-forest-700',
  danger:
    'border-danger-700 bg-danger-700 text-surface hover:border-danger-800 hover:bg-danger-800 ' +
    'focus-visible:outline-danger-700',
  'danger-ghost':
    'border-transparent bg-transparent text-danger-700 hover:bg-danger-50 hover:text-danger-800 ' +
    'focus-visible:outline-danger-700',
  neutral:
    'border-ink-400 bg-surface text-ink-800 hover:bg-forest-50 focus-visible:outline-forest-700',
  warning:
    'border-amber-600 bg-amber-50 text-amber-800 hover:brightness-95 focus-visible:outline-forest-700',
};

/**
 * Clingrove button: `<button clgButton variant="primary">`. Default variant is secondary.
 * Uses logical (start/end) spacing only, so it works in RTL and LTR.
 */
@Directive({
  selector: 'button[clgButton], a[clgButton]',
  host: {
    '[class]': 'classes()',
    '[attr.data-variant]': 'variant()',
  },
})
export class ClgButton {
  readonly variant = input<ClgButtonVariant>('secondary');

  protected readonly classes = computed(() => `${BASE} ${CLG_BUTTON_VARIANTS[this.variant()]}`);
}
