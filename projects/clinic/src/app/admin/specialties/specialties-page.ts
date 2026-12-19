import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgDialogService,
  ClgEmptyState,
  ClgEnableFromCatalogDialog,
  ClgPageHeader,
  ClgProgressBar,
  ClgSpecialtyNameDialog,
  ClgSwitch,
  EnableFromCatalogData,
  SpecialtyNameData,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';

import { AdminReferenceApi, AdminSpecialtiesApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import { Specialty } from '../admin.models';

/** Org Admin: specialties (LLD-TA-01 §5.2, UC-5). Never deleted: disabled and enabled. */
@Component({
  selector: 'app-specialties-page',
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
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.specialties.title" />

      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-end gap-2" data-testid="list-toolbar">
          <button clgButton type="button" data-testid="enable-from-list" (click)="enableFromList()">
            {{ 'admin.specialties.enableFromList' | transloco }}
          </button>
          <button
            clgButton
            variant="primary"
            type="button"
            data-testid="add-custom"
            (click)="addCustom()"
          >
            {{ 'admin.specialties.addCustom' | transloco }}
          </button>
        </div>

        @if (loading() && specialties().length === 0) {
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
          @if (specialties().length === 0) {
            <clg-empty-state titleKey="admin.specialties.empty">
              <button type="button" clgButton variant="primary" class="mt-2" (click)="addCustom()">
                {{ 'admin.specialties.addCustom' | transloco }}
              </button>
            </clg-empty-state>
          } @else {
            <ul
              class="flex flex-col divide-y divide-ink-200 overflow-hidden rounded-lg border border-ink-200 bg-surface shadow-sm"
            >
              @for (s of specialties(); track s.id) {
                <li
                  class="relative flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-forest-50/60"
                  data-testid="specialty-row"
                >
                  <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div class="flex min-w-0 flex-1 flex-col">
                      <!-- The name opens rename; the button covers the whole row. -->
                      <button
                        type="button"
                        class="text-start font-semibold text-forest-800 underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-forest-700"
                        [class.text-ink-600]="!s.active"
                        [id]="'specialty-name-' + s.id"
                        data-testid="rename"
                        (click)="rename(s)"
                      >
                        <span>{{ ar() ? s.nameAr : s.nameEn }}</span>
                      </button>
                      <span class="text-sm text-ink-600" [attr.lang]="ar() ? 'en' : 'ar'">
                        {{ ar() ? s.nameEn : s.nameAr }}
                      </span>
                    </div>
                    <clg-badge [tone]="s.catalogCode ? 'info' : 'neutral'">
                      {{
                        (s.catalogCode ? 'admin.specialties.catalog' : 'admin.specialties.custom')
                          | transloco
                      }}
                    </clg-badge>
                    <!-- Above the row button; named "Active" and described by the row's name. -->
                    <label
                      class="relative z-10 flex min-h-9 cursor-pointer items-center gap-2 text-sm text-ink-700"
                    >
                      <input
                        type="checkbox"
                        clgSwitch
                        data-testid="active-toggle"
                        [attr.aria-describedby]="'specialty-name-' + s.id"
                        [checked]="s.active"
                        [disabled]="busy() === s.id"
                        (change)="toggle(s, $event)"
                      />
                      {{ 'admin.status.active' | transloco }}
                    </label>
                  </div>
                  @if (rowErrors()[s.id]; as message) {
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
export class SpecialtiesPage {
  private readonly api = inject(AdminSpecialtiesApi);
  private readonly reference = inject(AdminReferenceApi);
  private readonly errors = inject(AdminErrors);
  private readonly dialogs = inject(ClgDialogService);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(false);
  protected readonly specialties = signal<Specialty[]>([]);
  /** Id of the specialty being enabled or disabled. */
  protected readonly busy = signal<string | null>(null);
  /** Messages shown under a row, e.g. specialty.in-use (R-6). */
  protected readonly rowErrors = signal<Readonly<Record<string, string>>>({});

  protected readonly skeletonRows = [1, 2, 3, 4];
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
    const data: EnableFromCatalogData = {
      specialties: this.api,
      reference: this.reference,
      existing: this.specialties(),
    };
    this.dialogs
      .open<boolean>(ClgEnableFromCatalogDialog, { data })
      .closed.subscribe((changed) => changed && this.load());
  }

  protected addCustom(): void {
    this.openNameDialog({ specialties: this.api });
  }

  protected rename(specialty: Specialty): void {
    this.openNameDialog({ specialties: this.api, specialty });
  }

  private openNameDialog(data: SpecialtyNameData): void {
    this.dialogs
      .open<boolean>(ClgSpecialtyNameDialog, { data })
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
