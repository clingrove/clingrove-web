import { Dir } from '@angular/cdk/bidi';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, map } from 'rxjs';

import { ClgLogo } from '../brand/logo.component';
import { ClgButton } from '../components/button.directive';
import { ClgToasts } from '../toast/toasts.component';
import { ClgMenuItem, activeMenuRoute, groupMenuItems, visibleMenuItems } from './menu';
import { CLG_MENU_ICONS } from './menu-icons';

/**
 * App layout: header (title, language switch, projected `[clgShellActions]` such as the user
 * menu), side menu filtered by the user's roles, the routed page, and the toasts.
 * Sets dir/lang on itself from the active language, so the whole layout flips for Arabic.
 *
 * Look: white header with the horizontal logo (the icon below md, never mirrored), a light side
 * menu (icons, optional group headings) that stays in view while the page scrolls, the active
 * item marked by a gold start edge, a pale green fill and aria-current="page", pages on paper.
 * Below md the menu opens over a dimmed page: focus moves into it, a tap outside or Escape
 * closes it (Escape returns focus to the menu button).
 */
@Component({
  selector: 'clg-shell',
  imports: [
    Dir,
    NgTemplateOutlet,
    RouterOutlet,
    RouterLink,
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
    '(document:keydown.escape)': 'closeMenu(true)',
  },
  template: `
    <header
      class="sticky top-0 z-30 flex items-center gap-3 border-b border-ink-200 bg-surface px-4 py-3 md:gap-4 md:px-6"
      data-testid="shell-header"
    >
      <button
        #toggle
        type="button"
        class="rounded-md p-2.5 text-forest-700 dense:p-2 hover:bg-forest-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700 md:hidden"
        data-testid="menu-toggle"
        [attr.aria-expanded]="menuOpen()"
        aria-controls="clg-shell-menu"
        [attr.aria-label]="'common.menu.toggle' | transloco"
        (click)="toggleMenu()"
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
        @if (languageInHeader()) {
          <button
            clgButton
            variant="ghost"
            type="button"
            data-testid="language"
            (click)="language.toggle()"
          >
            {{ 'common.language.switch' | transloco }}
          </button>
        }
      </div>
    </header>

    <!-- Dir: menus and overlays opened from the pages follow the current direction. -->
    <div class="relative flex flex-1" [dir]="language.direction()">
      @if (menuOpen()) {
        <!-- Phones: dim the page behind the open menu; a tap outside closes it. -->
        <div
          class="fixed inset-0 top-16 z-10 bg-ink-900/30 md:hidden"
          aria-hidden="true"
          data-testid="menu-backdrop"
          (click)="closeMenu()"
        ></div>
      }
      <nav
        #nav
        id="clg-shell-menu"
        class="fixed start-0 top-16 bottom-0 z-20 w-72 max-w-[85vw] shrink-0 overflow-y-auto border-e border-ink-200 bg-surface shadow-lg md:static md:block md:w-60 md:overflow-visible md:shadow-none"
        [class.hidden]="!menuOpen()"
        [attr.aria-label]="'common.menu.label' | transloco"
        data-testid="shell-menu"
      >
        <!-- Stays in view below the header while the page scrolls. -->
        <div
          class="flex flex-col gap-4 px-3 py-4 md:sticky md:top-17 md:max-h-[calc(100dvh-4.25rem)] md:overflow-y-auto"
        >
          @for (group of groups(); track $index) {
            <div class="flex flex-col gap-1">
              @if (group.groupKey; as groupKey) {
                <p
                  class="px-4 pb-1 text-xs font-semibold tracking-wide text-ink-600"
                  [id]="'clg-menu-group-' + $index"
                  data-testid="menu-group"
                >
                  {{ groupKey | transloco }}
                </p>
              }
              <ul
                class="flex flex-col gap-0.5"
                [attr.aria-labelledby]="group.groupKey ? 'clg-menu-group-' + $index : null"
              >
                @for (item of group.items; track item.labelKey) {
                  <li>
                    @if (item.route && !item.disabled) {
                      <a
                        class="group flex min-h-10 items-center gap-3 dense:min-h-0 rounded-e-md border-s-4 border-transparent px-3 py-2 text-sm text-ink-700 transition-colors hover:bg-ink-50 hover:text-ink-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-[current=page]:border-gold-400 aria-[current=page]:bg-forest-50 aria-[current=page]:font-semibold aria-[current=page]:text-forest-800"
                        [attr.aria-current]="item.route === activeRoute() ? 'page' : null"
                        [routerLink]="item.route"
                        data-testid="menu-item"
                        (click)="closeMenu()"
                      >
                        <ng-container *ngTemplateOutlet="icon; context: { $implicit: item.icon }" />
                        <span data-testid="menu-label">{{ item.labelKey | transloco }}</span>
                      </a>
                    } @else {
                      <span
                        class="flex min-h-10 items-center gap-3 border-s-4 border-transparent px-3 py-2 text-sm text-ink-500 dense:min-h-0"
                        aria-disabled="true"
                        data-testid="menu-item"
                      >
                        <ng-container *ngTemplateOutlet="icon; context: { $implicit: item.icon }" />
                        <span class="flex-1" data-testid="menu-label">{{
                          item.labelKey | transloco
                        }}</span>
                        <span
                          class="rounded-full border border-ink-200 bg-ink-50 px-2 text-xs text-ink-600"
                        >
                          {{ 'common.menu.soon' | transloco }}
                        </span>
                      </span>
                    }
                  </li>
                }
              </ul>
            </div>
          }
        </div>
      </nav>

      <ng-template #icon let-name>
        @if (name) {
          <svg
            class="size-5 shrink-0 text-ink-500 group-hover:text-ink-700 group-aria-[current=page]:text-forest-700"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            data-testid="menu-icon"
          >
            <path [attr.d]="icons[name]" />
          </svg>
        }
      </ng-template>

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
  /** Show the language switch in the header; turn off when the account menu holds it. */
  readonly languageInHeader = input(true);
  readonly menu = input<readonly ClgMenuItem[]>([]);
  /** Roles of the signed-in user; items needing other roles are hidden. */
  readonly roles = input<readonly string[]>([]);

  protected readonly menuOpen = signal(false);
  protected readonly items = computed(() => visibleMenuItems(this.menu(), this.roles()));
  protected readonly groups = computed(() => groupMenuItems(this.items()));
  private readonly router = inject(Router);
  /** Current URL, updated after each navigation. */
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Only the most specific matching item is current (not every parent route). */
  protected readonly activeRoute = computed(() => activeMenuRoute(this.items(), this.url()));
  protected readonly icons: Readonly<Record<string, string>> = CLG_MENU_ICONS;

  private readonly injector = inject(Injector);
  private readonly nav = viewChild.required<ElementRef<HTMLElement>>('nav');
  private readonly toggle = viewChild.required<ElementRef<HTMLButtonElement>>('toggle');

  protected toggleMenu(): void {
    if (this.menuOpen()) {
      this.closeMenu();
      return;
    }
    this.menuOpen.set(true);
    // Phones: move focus to the first link once the menu is shown.
    afterNextRender(() => this.nav().nativeElement.querySelector<HTMLElement>('a')?.focus(), {
      injector: this.injector,
    });
  }

  protected closeMenu(returnFocus = false): void {
    if (!this.menuOpen()) {
      return;
    }
    this.menuOpen.set(false);
    if (returnFocus) {
      this.toggle().nativeElement.focus();
    }
  }
}
