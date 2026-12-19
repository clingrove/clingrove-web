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
  ClgConfirmService,
  ClgDialogService,
  ClgEmptyState,
  ClgEnableFromCatalogDialog,
  ClgProgressBar,
  ClgSpecialtyNameDialog,
  ClgSwitch,
  EnableFromCatalogData,
  SpecialtiesBackend,
  Specialty,
  SpecialtyNameData,
  WriteErrors,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { OrgSetupApi } from './org-setup-api';
import { OrganizationsApi } from './organizations-api';

/**
 * Super User: specialties of one organization (LLD-TA-01 §5.2). Enable from the catalog, add
 * a custom one, rename, disable (after a confirm) and enable. Never deleted.
 */
@Component({
  selector: 'app-org-specialties-tab',
  imports: [TranslocoPipe, ClgAlert, ClgBadge, ClgButton, ClgEmptyState, ClgProgressBar, ClgSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div class="flex flex-wrap items-center justify-end gap-2" data-testid="list-toolbar">
      <button clgButton type="button" data-testid="enable-from-list" (click)="enableFromList()">
        {{ 'common.orgSetup.specialties.enableFromList' | transloco }}
      </button>
      <button
        clgButton
        variant="primary"
        type="button"
        data-testid="add-custom"
        (click)="addCustom()"
      >
        {{ 'common.orgSetup.specialties.addCustom' | transloco }}
      </button>
    </div>

    @if (loading()) {
      <clg-progress-bar />
    }
    @if (specialties().length === 0) {
      @if (!loading()) {
        <clg-empty-state titleKey="organizations.specialties.empty" data-testid="empty" />
      }
    } @else {
      <ul
        class="flex flex-col divide-y divide-ink-200 overflow-hidden rounded-lg border border-ink-200 bg-surface shadow-sm"
      >
        @for (s of specialties(); track s.id) {
          <li class="flex flex-col gap-2 px-4 py-3" data-testid="specialty-row">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div class="flex min-w-0 flex-1 flex-col">
                <button
                  type="button"
                  class="self-start text-start font-semibold text-forest-800 underline-offset-2 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-forest-700"
                  [class.text-ink-600]="!s.active"
                  [id]="'org-specialty-' + s.id"
                  data-testid="rename"
                  (click)="rename(s)"
                >
                  {{ name(s) }}
                </button>
                <span class="text-sm text-ink-600" [attr.lang]="ar() ? 'en' : 'ar'">
                  {{ ar() ? s.nameEn : s.nameAr }}
                </span>
              </div>
              <clg-badge [tone]="s.catalogCode ? 'info' : 'neutral'">
                {{
                  (s.catalogCode
                    ? 'organizations.specialties.catalog'
                    : 'organizations.specialties.custom'
                  ) | transloco
                }}
              </clg-badge>
              <label class="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-ink-700">
                <input
                  type="checkbox"
                  clgSwitch
                  data-testid="active-toggle"
                  [attr.aria-describedby]="'org-specialty-' + s.id"
                  [checked]="s.active"
                  [disabled]="busy() === s.id"
                  (change)="toggle(s, $event)"
                />
                {{ 'common.status.active' | transloco }}
              </label>
            </div>
            @if (rowErrors()[s.id]; as message) {
              <clg-alert data-testid="row-error">{{ message }}</clg-alert>
            }
          </li>
        }
      </ul>
    }
  `,
})
export class OrgSpecialtiesTab implements OnInit {
  private readonly setup = inject(OrgSetupApi);
  private readonly reference = inject(OrganizationsApi);
  private readonly errors = inject(WriteErrors);
  private readonly dialogs = inject(ClgDialogService);
  private readonly confirm = inject(ClgConfirmService);
  private readonly language = inject(LanguageService);

  readonly orgId = input.required<string>();

  private readonly api = computed<SpecialtiesBackend>(() => this.setup.specialties(this.orgId()));
  protected readonly loading = signal(false);
  protected readonly specialties = signal<Specialty[]>([]);
  /** Id of the specialty being enabled or disabled. */
  protected readonly busy = signal<string | null>(null);
  /** Messages under a row, e.g. specialty.in-use (R-6). */
  protected readonly rowErrors = signal<Readonly<Record<string, string>>>({});
  protected readonly ar = computed(() => this.language.language() === 'ar');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api()
      .list()
      .subscribe({
        next: (list) => {
          this.specialties.set(list);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected name(item: { nameAr: string; nameEn: string }): string {
    return localName(item, this.language.language());
  }

  protected toggle(specialty: Specialty, event: Event): void {
    const input = event.target as HTMLInputElement;
    // The switch shows the saved state until the server answers.
    input.checked = specialty.active;
    if (specialty.active) {
      this.confirm
        .ask({
          titleKey: 'organizations.specialties.disableDialog.title',
          messageKey: 'organizations.specialties.disableDialog.message',
          confirmKey: 'organizations.specialties.disableDialog.confirm',
          params: { name: this.name(specialty) },
          danger: true,
        })
        .subscribe((ok) => ok && this.setActive(specialty, false, input));
    } else {
      this.setActive(specialty, true, input);
    }
  }

  private setActive(specialty: Specialty, enable: boolean, input: HTMLInputElement): void {
    const api = this.api();
    const call = enable ? api.enable(specialty.id) : api.disable(specialty.id);
    this.setRowError(specialty.id, null);
    this.busy.set(specialty.id);
    call.subscribe({
      next: (saved) => {
        this.busy.set(null);
        input.checked = saved.active;
        this.specialties.update((list) => list.map((s) => (s.id === saved.id ? saved : s)));
      },
      error: (error: unknown) => {
        this.busy.set(null);
        input.checked = specialty.active;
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
      specialties: this.api(),
      reference: this.reference,
      existing: this.specialties(),
    };
    this.dialogs
      .open<boolean>(ClgEnableFromCatalogDialog, { data })
      .closed.subscribe((changed) => changed && this.load());
  }

  protected addCustom(): void {
    this.openNameDialog({ specialties: this.api() });
  }

  protected rename(specialty: Specialty): void {
    this.openNameDialog({ specialties: this.api(), specialty });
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
