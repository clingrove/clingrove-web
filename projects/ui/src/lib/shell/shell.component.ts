import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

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
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslocoPipe, ClgButton, ClgToasts],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-h-screen flex-col bg-slate-50',
    '[attr.dir]': 'language.direction()',
    '[attr.lang]': 'language.language()',
  },
  template: `
    <header
      class="flex items-center gap-4 border-b border-slate-200 bg-white px-4 py-3"
      data-testid="shell-header"
    >
      <button
        type="button"
        class="rounded-md p-2 text-slate-700 hover:bg-slate-100 md:hidden"
        data-testid="menu-toggle"
        [attr.aria-expanded]="menuOpen()"
        aria-controls="clg-shell-menu"
        [attr.aria-label]="'common.menu.toggle' | transloco"
        (click)="menuOpen.set(!menuOpen())"
      >
        ☰
      </button>
      <h1 class="text-xl font-bold text-teal-800">{{ titleKey() | transloco }}</h1>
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
        class="w-60 shrink-0 border-e border-slate-200 bg-white p-3 md:block"
        [class.hidden]="!menuOpen()"
        [attr.aria-label]="'common.menu.label' | transloco"
      >
        <ul class="flex flex-col gap-1">
          @for (item of items(); track item.labelKey) {
            <li>
              @if (item.route && !item.disabled) {
                <a
                  class="block rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-teal-50"
                  routerLinkActive="bg-teal-50 font-medium text-teal-800"
                  [routerLink]="item.route"
                  data-testid="menu-item"
                  (click)="menuOpen.set(false)"
                >
                  {{ item.labelKey | transloco }}
                </a>
              } @else {
                <span
                  class="flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm text-slate-400"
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

  /** Translation key of the app title in the header. */
  readonly titleKey = input('app.title');
  readonly menu = input<readonly ClgMenuItem[]>([]);
  /** Roles of the signed-in user; items needing other roles are hidden. */
  readonly roles = input<readonly string[]>([]);

  protected readonly menuOpen = signal(false);
  protected readonly items = computed(() => visibleMenuItems(this.menu(), this.roles()));
}
