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
  },
  template: `
    <header
      class="flex items-center gap-4 border-b border-ink-200 bg-surface px-4 py-3"
      data-testid="shell-header"
    >
      <button
        type="button"
        class="rounded-md p-2 text-ink-700 hover:bg-ink-100 md:hidden"
        data-testid="menu-toggle"
        [attr.aria-expanded]="menuOpen()"
        aria-controls="clg-shell-menu"
        [attr.aria-label]="'common.menu.toggle' | transloco"
        (click)="menuOpen.set(!menuOpen())"
      >
        ☰
      </button>
      <div class="flex items-center gap-3" data-testid="shell-brand">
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
            class="text-xs font-semibold tracking-[0.2em] text-ink-600 uppercase"
            aria-hidden="true"
            data-testid="shell-product-label"
          >
            {{ labelKey | transloco }}
          </span>
        }
      </div>
      <div class="ms-auto flex items-center gap-3">
        <ng-content select="[clgShellActions]" />
        <button clgButton type="button" data-testid="language" (click)="language.toggle()">
          {{ 'common.language.switch' | transloco }}
        </button>
      </div>
    </header>

    <div class="flex flex-1">
      <nav
        id="clg-shell-menu"
        class="w-60 shrink-0 border-e border-ink-200 bg-surface p-3 md:block"
        [class.hidden]="!menuOpen()"
        [attr.aria-label]="'common.menu.label' | transloco"
      >
        <ul class="flex flex-col gap-1">
          @for (item of items(); track item.labelKey) {
            <li>
              @if (item.route && !item.disabled) {
                <a
                  class="block rounded-md px-3 py-2 text-sm text-ink-700 hover:bg-forest-50"
                  routerLinkActive="bg-forest-50 font-semibold text-forest-700"
                  [routerLink]="item.route"
                  data-testid="menu-item"
                  (click)="menuOpen.set(false)"
                >
                  {{ item.labelKey | transloco }}
                </a>
              } @else {
                <span
                  class="flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm text-ink-500"
                  aria-disabled="true"
                  data-testid="menu-item"
                >
                  {{ item.labelKey | transloco }}
                  <span class="text-xs">{{ 'common.menu.soon' | transloco }}</span>
                </span>
              }
            </li>
          }
        </ul>
      </nav>

      <main class="min-w-0 flex-1 p-6">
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
