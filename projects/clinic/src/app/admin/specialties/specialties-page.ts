import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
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
import { Observable } from 'rxjs';

import { AdminSpecialtiesApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import { Specialty } from '../admin.models';
import {
  EnableFromCatalogData,
  EnableFromCatalogDialog,
  SpecialtyNameData,
  SpecialtyNameDialog,
} from './specialty-dialogs';

/** Org Admin: specialties (LLD-TA-01 §5.2, UC-5). Never deleted: disabled and enabled. */
@Component({
  selector: 'app-specialties-page',
  imports: [TranslocoPipe, ClgBadge, ClgButton, ClgEmptyState, ClgPageHeader, ClgProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-4xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.specialties.title">
        <button
          clgButton
          clgPageHeaderActions
          type="button"
          data-testid="enable-from-list"
          (click)="enableFromList()"
        >
          {{ 'admin.specialties.enableFromList' | transloco }}
        </button>
        <button
          clgButton
          clgPageHeaderActions
          variant="primary"
          type="button"
          data-testid="add-custom"
          (click)="addCustom()"
        >
          {{ 'admin.specialties.addCustom' | transloco }}
        </button>
      </clg-page-header>
      @if (loading()) {
        <clg-progress-bar />
      }
      @if (!loading() && specialties().length === 0) {
        <clg-empty-state titleKey="admin.specialties.empty" />
      } @else {
        <ul
          class="flex flex-col divide-y divide-ink-200 rounded-lg border border-ink-200 bg-surface shadow-sm"
        >
          @for (s of specialties(); track s.id) {
            <li class="flex flex-col gap-2 px-4 py-3" data-testid="specialty-row">
              <div class="flex flex-wrap items-center gap-3">
                <div class="flex flex-1 flex-col">
                  <span class="font-medium text-ink-900" [class.text-ink-400]="!s.active">
                    {{ ar() ? s.nameAr : s.nameEn }}
                  </span>
                  <span class="text-xs text-ink-600" [attr.lang]="ar() ? 'en' : 'ar'">
                    {{ ar() ? s.nameEn : s.nameAr }}
                  </span>
                </div>
                <clg-badge [tone]="s.catalogCode ? 'info' : 'neutral'">
                  {{
                    (s.catalogCode ? 'admin.specialties.catalog' : 'admin.specialties.custom')
                      | transloco
                  }}
                </clg-badge>
                <button
                  type="button"
                  class="text-sm font-medium text-forest-700 hover:underline"
                  data-testid="rename"
                  (click)="rename(s)"
                >
                  {{ 'admin.specialties.rename' | transloco }}
                </button>
                <label class="flex items-center gap-2 text-sm text-ink-700">
                  <input
                    type="checkbox"
                    role="switch"
                    class="size-4 accent-forest-700"
                    data-testid="active-toggle"
                    [checked]="s.active"
                    [disabled]="busy() === s.id"
                    (change)="toggle(s, $event)"
                  />
                  {{ (s.active ? 'admin.status.active' : 'admin.status.inactive') | transloco }}
                </label>
              </div>
              @if (rowErrors()[s.id]; as message) {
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
export class SpecialtiesPage {
  private readonly api = inject(AdminSpecialtiesApi);
  private readonly errors = inject(AdminErrors);
  private readonly dialogs = inject(ClgDialogService);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(false);
  protected readonly specialties = signal<Specialty[]>([]);
  /** Id of the specialty being enabled or disabled. */
  protected readonly busy = signal<string | null>(null);
  /** Messages shown under a row, e.g. specialty.in-use (R-6). */
  protected readonly rowErrors = signal<Readonly<Record<string, string>>>({});

  protected readonly ar = () => this.language.language() === 'ar';

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (list) => {
        this.specialties.set(list);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected toggle(specialty: Specialty, event: Event): void {
    const input = event.target as HTMLInputElement;
    const enable = input.checked;
    const call: Observable<Specialty> = enable
      ? this.api.enable(specialty.id)
      : this.api.disable(specialty.id);
    this.setRowError(specialty.id, null);
    this.busy.set(specialty.id);
    call.subscribe({
      next: (saved) => {
        this.busy.set(null);
        this.specialties.update((list) => list.map((s) => (s.id === saved.id ? saved : s)));
      },
      error: (error: unknown) => {
        this.busy.set(null);
        input.checked = specialty.active; // the switch goes back
        // R-6 (specialty.in-use) and other refusals are shown under the row, not as a toast.
        const result = this.errors.handle(error, { inline: true });
        if (result.message) {
          this.setRowError(specialty.id, result.message);
        }
      },
    });
  }

  protected enableFromList(): void {
    const data: EnableFromCatalogData = { existing: this.specialties() };
    this.dialogs
      .open<boolean>(EnableFromCatalogDialog, { data })
      .closed.subscribe((changed) => changed && this.load());
  }

  protected addCustom(): void {
    this.openNameDialog({});
  }

  protected rename(specialty: Specialty): void {
    this.openNameDialog({ specialty });
  }

  private openNameDialog(data: SpecialtyNameData): void {
    this.dialogs
      .open<boolean>(SpecialtyNameDialog, { data })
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
