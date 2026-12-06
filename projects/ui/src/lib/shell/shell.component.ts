import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { ClgLogo } from '../brand/logo.component';
import { ClgButton } from '../components/button.directive';
import { ClgToasts } from '../toast/toasts.component';
import { ClgMenuItem, visibleMenuItems } from './menu';

/**
 * App layout: header (title, language switch, projected `[clgShellActions]` such as the user
 * menu), side menu filtered by the user's roles, the routed page, and the toasts.
 * Sets dir/lang on itself from the active language, so the whole layout flips for Arabic.
 *
 * Look (brand portfolio p.10): white header with the horizontal logo (the icon below md, never
 * mirrored), forest side menu with paper text, the active item marked by a gold start edge and
 * aria-current="page", pages on paper. Below md the menu opens over the page; Escape closes it.
 */
@Component({
  selector: 'clg-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TranslocoPipe,
    ClgButton,
    ClgLogo,
    ClgToasts,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-h-screen flex-col bg-paper text-ink-900',
    '[attr.dir]': 'language.direction()',
    '[attr.lang]': 'language.language()',
    '(keydown.escape)': 'menuOpen.set(false)',
  },
  template: `
    <header
      class="sticky top-0 z-30 flex items-center gap-3 border-b border-ink-200 bg-surface px-4 py-3 md:gap-4 md:px-6"
      data-testid="shell-header"
    >
      <button
        type="button"
        class="rounded-md p-2 text-forest-700 hover:bg-forest-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700 md:hidden"
        data-testid="menu-toggle"
        [attr.aria-expanded]="menuOpen()"
        aria-controls="clg-shell-menu"
        [attr.aria-label]="'common.menu.toggle' | transloco"
        (click)="menuOpen.set(!menuOpen())"
      >
        <svg class="block size-5" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path
            d="M3 5h14M3 10h14M3 15h14"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
      </button>
      <div class="flex min-w-0 items-center gap-3" data-testid="shell-brand">
        <h1>
          <span class="sr-only">{{ titleKey() | transloco }}</span>
          <span class="hidden h-10 md:block">
            <clg-logo class="h-full" variant="horizontal" [decorative]="true" />
          </span>
          <span class="block h-9 md:hidden">
            <clg-logo class="h-full" variant="icon" [decorative]="true" />
          </span>
        </h1>
        @if (productLabelKey(); as labelKey) {
          <span
            class="border-s border-ink-200 ps-3 text-xs font-semibold tracking-[0.2em] text-grove-700 uppercase"
            aria-hidden="true"
            data-testid="shell-product-label"
          >
            {{ labelKey | transloco }}
          </span>
        }
      </div>
      <div class="ms-auto flex items-center gap-2 md:gap-3">
        <ng-content select="[clgShellActions]" />
        <button
          clgButton
          variant="ghost"
          type="button"
          data-testid="language"
          (click)="language.toggle()"
        >
          {{ 'common.language.switch' | transloco }}
        </button>
      </div>
    </header>

    <div class="relative flex flex-1">
      <nav
        id="clg-shell-menu"
        class="absolute inset-y-0 start-0 z-20 w-64 shrink-0 bg-forest-700 px-3 py-4 text-paper shadow-lg md:static md:block md:w-60 md:shadow-none"
        [class.hidden]="!menuOpen()"
        [attr.aria-label]="'common.menu.label' | transloco"
        data-testid="shell-menu"
      >
        <ul class="flex flex-col gap-1">
          @for (item of items(); track item.labelKey) {
            <li>
              @if (item.route && !item.disabled) {
                <a
                  class="block rounded-e-md border-s-4 border-transparent px-3 py-2 text-sm text-paper/85 transition-colors hover:bg-forest-600 hover:text-paper focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold-400 aria-[current=page]:border-gold-400 aria-[current=page]:bg-forest-800 aria-[current=page]:font-semibold aria-[current=page]:text-paper"
                  routerLinkActive
                  ariaCurrentWhenActive="page"
                  [routerLink]="item.route"
                  data-testid="menu-item"
                  (click)="menuOpen.set(false)"
                >
                  {{ item.labelKey | transloco }}
                </a>
              } @else {
                <span
                  class="flex items-center justify-between gap-2 border-s-4 border-transparent px-3 py-2 text-sm text-paper/70"
                  aria-disabled="true"
                  data-testid="menu-item"
                >
                  {{ item.labelKey | transloco }}
                  <span class="rounded-full border border-paper/30 px-2 text-xs">
                    {{ 'common.menu.soon' | transloco }}
                  </span>
                </span>
              }
            </li>
          }
        </ul>
      </nav>

      <main class="min-w-0 flex-1 bg-paper px-4 py-6 md:px-8 md:py-8" data-testid="shell-main">
        <router-outlet />
      </main>
    </div>

    <clg-toasts />
  `,
})
export class ClgShell {
  protected readonly language = inject(LanguageService);

  /** Translation key of the app title: the header's accessible name next to the logo. */
  readonly titleKey = input('app.title');
  /** Optional translation key of a small label after the logo (e.g. "Platform"). */
  readonly productLabelKey = input<string>();
  readonly menu = input<readonly ClgMenuItem[]>([]);
  /** Roles of the signed-in user; items needing other roles are hidden. */
  readonly roles = input<readonly string[]>([]);

  protected readonly menuOpen = signal(false);
  protected readonly items = computed(() => visibleMenuItems(this.menu(), this.roles()));
}
