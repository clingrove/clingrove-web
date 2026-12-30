import { Dir } from '@angular/cdk/bidi';
import { CdkMenu, CdkMenuItem, CdkMenuItemRadio, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { AuthService } from './auth.service';

/** Opens under the button, aligned to its end edge (right in English, left in Arabic). */
const BELOW_END: ConnectedPosition[] = [
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
];

const ITEM =
  'flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm text-ink-800 dense:min-h-0 ' +
  'outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 ' +
  'focus-visible:-outline-offset-2 focus-visible:outline-forest-700';

/**
 * Account menu for the app header: a button with the user's initials and name opens a menu with
 * the name and email, the language choice and Log out. Keyboard and screen-reader behaviour
 * (arrow keys, Escape, focus back to the button) come from the CDK menu.
 */
@Component({
  selector: 'clg-user-menu',
  imports: [TranslocoPipe, Dir, CdkMenuTrigger, CdkMenu, CdkMenuItem, CdkMenuItemRadio],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Dir: the menu opens in the current direction, also after a language switch. -->
    <div [dir]="language.direction()">
      <button
        type="button"
        class="flex min-h-10 items-center gap-2 rounded-full border border-transparent py-1 ps-1 pe-1 text-sm font-medium text-ink-800 transition-colors hover:border-ink-200 hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700 aria-expanded:border-ink-200 aria-expanded:bg-ink-50 md:pe-3"
        data-testid="user-menu-trigger"
        [cdkMenuTriggerFor]="menu"
        [cdkMenuPosition]="position"
      >
        <span
          class="flex size-8 shrink-0 items-center justify-center rounded-full bg-forest-700 text-xs font-semibold text-paper"
          aria-hidden="true"
          data-testid="user-initials"
          >{{ initials() }}</span
        >
        <span class="sr-only max-w-48 truncate md:not-sr-only" data-testid="user-name">
          {{ auth.user()?.fullName }}
        </span>
        <!-- Read after the visible name, so the button is found by what it shows. -->
        <span class="sr-only">{{ 'common.auth.accountMenu' | transloco }}</span>
        <svg
          class="hidden size-4 shrink-0 text-ink-500 md:block"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fill-rule="evenodd"
            d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
            clip-rule="evenodd"
          />
        </svg>
      </button>
    </div>

    <ng-template #menu>
      <div
        cdkMenu
        class="flex w-64 flex-col rounded-lg border border-ink-200 bg-surface p-1.5 shadow-lg"
        data-testid="user-menu"
      >
        <div class="flex flex-col px-3 py-2">
          <span class="truncate text-sm font-semibold text-ink-900">
            {{ auth.user()?.fullName }}
          </span>
          @if (auth.user()?.email; as email) {
            <span class="truncate text-xs text-ink-600" data-testid="user-email">
              <span dir="ltr">{{ email }}</span>
            </span>
          }
        </div>

        <div class="my-1 border-t border-ink-200" role="separator"></div>

        <div role="group" [attr.aria-label]="'common.language.label' | transloco">
          <p class="px-3 pt-1 pb-1 text-xs font-semibold text-ink-600" aria-hidden="true">
            {{ 'common.language.label' | transloco }}
          </p>
          @for (option of languages; track option.code) {
            <button
              type="button"
              cdkMenuItemRadio
              [class]="itemClass"
              [attr.lang]="option.code"
              [attr.data-testid]="'language-' + option.code"
              [cdkMenuItemChecked]="language.language() === option.code"
              (cdkMenuItemTriggered)="language.use(option.code)"
            >
              <span
                class="flex size-4 shrink-0 items-center justify-center rounded-full border border-ink-400"
                [class.border-forest-700]="language.language() === option.code"
                aria-hidden="true"
              >
                @if (language.language() === option.code) {
                  <span class="size-2 rounded-full bg-forest-700"></span>
                }
              </span>
              {{ option.name }}
            </button>
          }
        </div>

        <div class="my-1 border-t border-ink-200" role="separator"></div>

        <button
          type="button"
          cdkMenuItem
          [class]="itemClass + ' text-danger-700 hover:bg-danger-50 focus-visible:bg-danger-50'"
          data-testid="logout"
          (cdkMenuItemTriggered)="auth.logout()"
        >
          <svg
            class="size-4 shrink-0 rtl:rotate-180"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M3 4.25A2.25 2.25 0 0 1 5.25 2h5.5A2.25 2.25 0 0 1 13 4.25v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 0-.75-.75h-5.5a.75.75 0 0 0-.75.75v11.5c0 .414.336.75.75.75h5.5a.75.75 0 0 0 .75-.75v-2a.75.75 0 0 1 1.5 0v2A2.25 2.25 0 0 1 10.75 18h-5.5A2.25 2.25 0 0 1 3 15.75V4.25Zm9.47 2.47a.75.75 0 0 1 1.06 0l2.75 2.75a.75.75 0 0 1 0 1.06l-2.75 2.75a.75.75 0 1 1-1.06-1.06l1.47-1.47H7.75a.75.75 0 0 1 0-1.5h6.19l-1.47-1.47a.75.75 0 0 1 0-1.06Z"
              clip-rule="evenodd"
            />
          </svg>
          {{ 'common.auth.logout' | transloco }}
        </button>
      </div>
    </ng-template>
  `,
})
export class ClgUserMenu {
  protected readonly auth = inject(AuthService);
  protected readonly language = inject(LanguageService);

  protected readonly position = BELOW_END;
  protected readonly itemClass = ITEM;
  /** Each language in its own script, so it can be found whatever the current language. */
  protected readonly languages = [
    { code: 'ar', name: 'العربية' },
    { code: 'en', name: 'English' },
  ] as const;

  /** First letters of the first two words of the name: "Super Dev" → "SD", "أحمد علي" → "أع". */
  protected readonly initials = computed(() =>
    (this.auth.user()?.fullName ?? '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join('')
      .toUpperCase(),
  );
}
