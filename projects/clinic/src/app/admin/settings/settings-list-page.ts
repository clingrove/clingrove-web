import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgDialogService,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
  ClgSwitch,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AdminErrors } from '../admin-errors';
import { PatientSettingsApi } from './patient-settings-api';
import { Payer, ReferralSource, SettingsKind } from './patient-settings.models';
import { SettingsItemData, SettingsItemDialog } from './settings-item-dialog';

type Entry = Payer | ReferralSource;

/**
 * Org Admin: payers or referral sources (LLD-PAT-03 §6, §7), from the route's `kind`.
 * Never deleted: disabled entries stay on old records but cannot be chosen again.
 */
@Component({
  selector: 'app-settings-list-page',
  imports: [
    TranslocoPipe,
    ClgAlert,
    ClgBadge,
    ClgButton,
    ClgEmptyState,
    ClgPageHeader,
    ClgProgressBar,
    ClgSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" [titleKey]="prefix() + '.title'" />

      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-3" data-testid="list-toolbar">
          <p class="max-w-2xl flex-1 text-sm text-ink-600">{{ prefix() + '.hint' | transloco }}</p>
          <button
            clgButton
            variant="primary"
            type="button"
            class="ms-auto"
            data-testid="add"
            (click)="add()"
          >
            {{ prefix() + '.add' | transloco }}
          </button>
        </div>

        @if (loading() && entries().length === 0) {
          <ul
            class="flex flex-col divide-y divide-ink-200 rounded-lg border border-ink-200 bg-surface shadow-sm"
            aria-hidden="true"
            data-testid="list-skeleton"
          >
            @for (row of skeletonRows; track row) {
              <li class="flex items-center gap-4 px-4 py-4">
                <div class="flex flex-1 flex-col gap-2">
                  <div
                    class="h-3 w-40 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
                  ></div>
                  <div
                    class="h-2.5 w-24 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
                  ></div>
                </div>
                <div
                  class="h-6 w-11 animate-pulse rounded-full bg-ink-100 motion-reduce:animate-none"
                ></div>
              </li>
            }
          </ul>
        } @else {
          @if (loading()) {
            <clg-progress-bar />
          }
          @if (entries().length === 0) {
            <clg-empty-state [titleKey]="prefix() + '.empty'">
              <button type="button" clgButton variant="primary" class="mt-2" (click)="add()">
                {{ prefix() + '.add' | transloco }}
              </button>
            </clg-empty-state>
          } @else {
            <ul
              class="flex flex-col divide-y divide-ink-200 overflow-hidden rounded-lg border border-ink-200 bg-surface shadow-sm"
            >
              @for (e of entries(); track e.id) {
                <li
                  class="relative flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-forest-50/60"
                  data-testid="settings-row"
                >
                  <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div class="flex min-w-0 flex-1 flex-col">
                      <!-- The name opens edit; the button covers the whole row. -->
                      <button
                        type="button"
                        class="text-start font-semibold text-forest-800 underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-forest-700"
                        [class.text-ink-600]="!e.active"
                        [id]="'entry-name-' + e.id"
                        data-testid="edit"
                        (click)="edit(e)"
                      >
                        <span data-testid="entry-name">{{ ar() ? e.nameAr : e.nameEn }}</span>
                      </button>
                      <span class="text-sm text-ink-600" [attr.lang]="ar() ? 'en' : 'ar'">
                        {{ ar() ? e.nameEn : e.nameAr }}
                      </span>
                    </div>
                    @if (typeOf(e); as type) {
                      <clg-badge
                        [tone]="type === 'INSURANCE' ? 'info' : 'neutral'"
                        data-testid="payer-type"
                      >
                        {{ 'admin.payers.types.' + type | transloco }}
                      </clg-badge>
                    }
                    <!-- Above the row button; named "Active" and described by the row's name. -->
                    <label
                      class="relative z-10 flex min-h-9 cursor-pointer items-center gap-2 text-sm text-ink-700"
                    >
                      <input
                        type="checkbox"
                        clgSwitch
                        data-testid="active-toggle"
                        [attr.aria-describedby]="'entry-name-' + e.id"
                        [checked]="e.active"
                        [disabled]="busy() === e.id"
                        (change)="toggle(e, $event)"
                      />
                      {{ 'admin.status.active' | transloco }}
                    </label>
                  </div>
                  @if (rowErrors()[e.id]; as message) {
                    <clg-alert class="relative z-10" data-testid="row-error">{{
                      message
                    }}</clg-alert>
                  }
                </li>
              }
            </ul>
          }
        }
      </div>
    </section>
  `,
})
export class SettingsListPage implements OnInit {
  private readonly api = inject(PatientSettingsApi);
  private readonly errors = inject(AdminErrors);
  private readonly dialogs = inject(ClgDialogService);
  private readonly language = inject(LanguageService);

  /** From the route data. */
  readonly kind = input.required<SettingsKind>();

  protected readonly prefix = computed(() =>
    this.kind() === 'payers' ? 'admin.payers' : 'admin.referralSources',
  );
  protected readonly loading = signal(false);
  protected readonly entries = signal<Entry[]>([]);
  protected readonly busy = signal<string | null>(null);
  protected readonly rowErrors = signal<Readonly<Record<string, string>>>({});
  protected readonly skeletonRows = [1, 2, 3, 4];
  protected readonly ar = () => this.language.language() === 'ar';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api
      .list(this.kind())
      .list()
      .subscribe({
        next: (list) => {
          this.entries.set(list);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected typeOf(entry: Entry): Payer['type'] | null {
    return 'type' in entry ? entry.type : null;
  }

  protected add(): void {
    this.open({ kind: this.kind() });
  }

  protected edit(item: Entry): void {
    this.open({ kind: this.kind(), item });
  }

  protected toggle(entry: Entry, event: Event): void {
    const input = event.target as HTMLInputElement;
    this.setRowError(entry.id, null);
    this.busy.set(entry.id);
    this.api
      .list(this.kind())
      .setActive(entry.id, input.checked)
      .subscribe({
        next: (saved) => {
          this.busy.set(null);
          this.entries.update((list) => list.map((e) => (e.id === saved.id ? saved : e)));
        },
        error: (error: unknown) => {
          this.busy.set(null);
          input.checked = entry.active; // the switch goes back
          const result = this.errors.handle(error, { inline: true });
          if (result.message) {
            this.setRowError(entry.id, result.message);
          }
        },
      });
  }

  private open(data: SettingsItemData): void {
    this.dialogs
      .open<boolean>(SettingsItemDialog, { data })
      .closed.subscribe((changed) => changed && this.load());
  }

  private setRowError(id: string, message: string | null): void {
    const next = { ...this.rowErrors() };
    if (message) {
      next[id] = message;
    } else {
      delete next[id];
    }
    this.rowErrors.set(next);
  }
}
