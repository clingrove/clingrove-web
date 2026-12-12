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
  ClgBadge,
  ClgButton,
  ClgDialogService,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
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
  imports: [TranslocoPipe, ClgBadge, ClgButton, ClgEmptyState, ClgPageHeader, ClgProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-4xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" [titleKey]="prefix() + '.title'">
        <button
          clgButton
          clgPageHeaderActions
          variant="primary"
          type="button"
          data-testid="add"
          (click)="add()"
        >
          {{ prefix() + '.add' | transloco }}
        </button>
      </clg-page-header>
      <p class="text-sm text-ink-600">{{ prefix() + '.hint' | transloco }}</p>
      @if (loading()) {
        <clg-progress-bar />
      }
      @if (!loading() && entries().length === 0) {
        <clg-empty-state [titleKey]="prefix() + '.empty'" />
      } @else {
        <ul
          class="flex flex-col divide-y divide-ink-200 rounded-lg border border-ink-200 bg-surface shadow-sm"
        >
          @for (e of entries(); track e.id) {
            <li class="flex flex-col gap-2 px-4 py-3" data-testid="settings-row">
              <div class="flex flex-wrap items-center gap-3">
                <div class="flex flex-1 flex-col">
                  <span
                    class="font-medium text-ink-900"
                    [class.text-ink-400]="!e.active"
                    data-testid="entry-name"
                  >
                    {{ ar() ? e.nameAr : e.nameEn }}
                  </span>
                  <span class="text-xs text-ink-600" [attr.lang]="ar() ? 'en' : 'ar'">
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
                <button
                  type="button"
                  class="text-sm font-medium text-forest-700 hover:underline"
                  data-testid="edit"
                  (click)="edit(e)"
                >
                  {{ 'admin.actions.edit' | transloco }}
                </button>
                <label class="flex items-center gap-2 text-sm text-ink-700">
                  <input
                    type="checkbox"
                    role="switch"
                    class="size-4 accent-forest-700"
                    data-testid="active-toggle"
                    [checked]="e.active"
                    [disabled]="busy() === e.id"
                    (change)="toggle(e, $event)"
                  />
                  {{ (e.active ? 'admin.status.active' : 'admin.status.inactive') | transloco }}
                </label>
              </div>
              @if (rowErrors()[e.id]; as message) {
                <p
                  class="rounded-md border-s-4 border-gold-500 bg-gold-50 px-3 py-2 text-sm text-ink-900"
                  role="alert"
                  data-testid="row-error"
                >
                  {{ message }}
                </p>
              }
            </li>
          }
        </ul>
      }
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
