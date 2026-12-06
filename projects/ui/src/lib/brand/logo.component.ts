import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import {
  CLG_LOGO_ARTWORK,
  CLG_LOGO_GLYPHS,
  CLG_LOGO_PALETTES,
  ClgLogoTone,
  ClgLogoVariant,
} from './brand-logos';

/**
 * The Clingrove logo as inline SVG (no extra request, CSP `'self'` safe), drawn from the
 * designer's outlined artwork. Never mirrored: in RTL it stays a block at the start side.
 *
 * Minimum widths on screen (brand portfolio p.4): stacked 120 px, horizontal 140 px, icon 16 px.
 * Below that use the wordmark or the icon. Size it with a height or width class on the host.
 */
@Component({
  selector: 'clg-logo',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-block shrink-0 leading-none',
    dir: 'ltr',
    '[attr.data-variant]': 'variant()',
    '[attr.data-tone]': 'tone()',
  },
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      class="block h-full w-auto"
      [attr.viewBox]="viewBox()"
      [attr.role]="decorative() ? null : 'img'"
      [attr.aria-hidden]="decorative() ? 'true' : null"
      [attr.aria-label]="decorative() ? null : ('common.brand.logoAlt' | transloco)"
      focusable="false"
    >
      @for (shape of shapes(); track $index) {
        @if (shape.strokeWidth) {
          <path
            fill="none"
            [attr.transform]="shape.transform"
            [attr.d]="shape.d"
            [attr.stroke]="shape.color"
            [attr.stroke-width]="shape.strokeWidth"
            [attr.stroke-linecap]="shape.lineCap"
          />
        } @else {
          <path [attr.transform]="shape.transform" [attr.d]="shape.d" [attr.fill]="shape.color" />
        }
      }
    </svg>
  `,
})
export class ClgLogo {
  /** icon = forest tile; mark = bare ring and leaf; wordmark; horizontal = tile + name + slogan; stacked = name + slogan. */
  readonly variant = input<ClgLogoVariant>('horizontal');
  /** color for paper/white backgrounds, reversed for forest backgrounds. */
  readonly tone = input<ClgLogoTone>('color');
  /** Hide from assistive technology when the name is already given next to it. */
  readonly decorative = input(false);

  private readonly artwork = computed(() => CLG_LOGO_ARTWORK[this.variant()]);
  protected readonly viewBox = computed(
    () => `0 0 ${this.artwork().width} ${this.artwork().height}`,
  );
  protected readonly shapes = computed(() => {
    const palette = CLG_LOGO_PALETTES[this.tone()];
    const bareMark = this.variant() === 'mark';
    return this.artwork().shapes.map(({ glyph, x, y, scale }) => {
      const { role, ...art } = CLG_LOGO_GLYPHS[glyph];
      // Without its tile the ring takes the tile's colour, so it stays visible on the background.
      const colorRole = bareMark && role === 'ring' ? 'markRing' : role;
      return {
        ...art,
        color: palette[colorRole],
        transform: `translate(${x} ${y})` + (scale ? ` scale(${scale})` : ''),
      };
    });
  });
}
