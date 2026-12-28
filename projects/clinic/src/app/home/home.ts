import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '@clingrove/auth';
import { CLG_MENU_ICONS, ClgPageHeader, groupMenuItems, visibleMenuItems } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { SCHEDULER_ENABLED } from '../clinic-config';
import { clinicMenu } from '../menu';

/**
 * Start page inside the shell: a welcome and one shortcut card per page the user may open, in
 * the same groups and order as the side menu (built from the same menu and the user's roles).
 */
@Component({
  selector: 'app-home',
  imports: [TranslocoPipe, RouterLink, ClgPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="app.subtitle" titleKey="app.home.title">
        <p class="text-sm text-ink-600" data-testid="home-hint">
          {{ 'app.home.hint' | transloco }}
        </p>
      </clg-page-header>
      @for (group of groups(); track $index) {
        <section class="flex flex-col gap-3" data-testid="shortcut-group">
          @if (group.groupKey) {
            <h3
              class="font-[family-name:var(--clg-font-body)] text-xs font-semibold tracking-wider text-ink-600 uppercase"
              [id]="'home-group-' + $index"
            >
              {{ group.groupKey | transloco }}
            </h3>
          }
          <ul
            class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            [attr.aria-labelledby]="group.groupKey ? 'home-group-' + $index : null"
          >
            @for (item of group.items; track item.labelKey) {
              <li>
                <a
                  class="group flex min-h-16 items-center gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm transition-colors hover:border-forest-300 hover:bg-forest-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700"
                  data-testid="shortcut"
                  [routerLink]="item.route"
                >
                  <span
                    class="flex size-10 shrink-0 items-center justify-center rounded-full bg-forest-50 text-forest-700 group-hover:bg-surface"
                    aria-hidden="true"
                  >
                    <svg
                      class="size-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path [attr.d]="icons[item.icon ?? '']" />
                    </svg>
                  </span>
                  <span class="flex-1 font-semibold text-ink-900">
                    {{ item.labelKey | transloco }}
                  </span>
                  <svg
                    class="size-5 shrink-0 text-ink-400 rtl:-scale-x-100"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fill-rule="evenodd"
                      d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
                      clip-rule="evenodd"
                    />
                  </svg>
                </a>
              </li>
            }
          </ul>
        </section>
      }
    </section>
  `,
})
export class Home {
  private readonly auth = inject(AuthService);
  private readonly menu = clinicMenu(inject(SCHEDULER_ENABLED));

  protected readonly icons: Readonly<Record<string, string>> = CLG_MENU_ICONS;
  /** The side menu's pages this user may open (no placeholders), in its groups. */
  protected readonly groups = computed(() =>
    groupMenuItems(
      visibleMenuItems(this.menu, this.auth.roles()).filter((i) => i.route && !i.disabled),
    ),
  );
}
