import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import {
  Center,
  CentersBackend,
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgConfirmService,
  ClgEmptyState,
  ClgPagination,
  ClgProgressBar,
  WriteErrors,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { formatDate } from './format';
import { OrgSetupApi } from './org-setup-api';

/**
 * Super User: centers of one organization (LLD-TA-01 §5.3). New, edit, deactivate (after a
 * confirm) and reactivate. Never deleted.
 */
@Component({
  selector: 'app-org-centers-tab',
  imports: [
    RouterLink,
    TranslocoPipe,
    ClgAlert,
    ClgBadge,
    ClgButton,
    ClgEmptyState,
    ClgPagination,
    ClgProgressBar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div class="flex flex-wrap items-center justify-end gap-2" data-testid="list-toolbar">
      <a clgButton variant="primary" data-testid="new-center" [routerLink]="['centers', 'new']">
        {{ 'organizations.centers.new' | transloco }}
      </a>
    </div>

    @if (loading()) {
      <clg-progress-bar />
    }
    @if (centers().length === 0) {
      @if (!loading()) {
        <clg-empty-state titleKey="organizations.centers.empty" data-testid="empty" />
      }
    } @else {
      <ul class="grid items-start gap-4 xl:grid-cols-2">
        @for (c of centers(); track c.id) {
          <li
            class="flex flex-col rounded-lg border border-ink-200 bg-surface shadow-sm"
            data-testid="center-row"
          >
            <div class="flex flex-wrap items-start gap-3 p-4 pb-3">
              <div class="flex min-w-0 flex-1 flex-col gap-1">
                <h3
                  class="text-lg leading-snug font-semibold text-forest-800"
                  [class.text-ink-600]="!c.active"
                >
                  {{ name(c) }}
                </h3>
                <span class="text-sm text-ink-600">{{ name(c.governorate) }} · {{ c.city }}</span>
              </div>
              <clg-badge [tone]="c.active ? 'success' : 'neutral'" data-testid="center-status">
                {{ (c.active ? 'common.status.active' : 'common.status.inactive') | transloco }}
              </clg-badge>
            </div>
            <dl class="flex flex-col gap-2 border-t border-ink-200 px-4 py-3 text-sm">
              <div class="flex flex-wrap gap-x-3">
                <dt class="w-32 shrink-0 text-ink-600">
                  {{ 'common.orgSetup.fields.mohLicenseExpiry' | transloco }}
                </dt>
                <dd class="font-medium" [class.text-danger-700]="c.licenseExpired">
                  {{ date(c.mohLicenseExpiry) }}
                </dd>
              </div>
              <div class="flex flex-wrap gap-x-3">
                <dt class="w-32 shrink-0 text-ink-600">
                  {{ 'common.orgSetup.fields.centerSpecialties' | transloco }}
                </dt>
                <dd class="min-w-0 flex-1">
                  <ul class="flex flex-wrap gap-1.5">
                    @for (s of c.specialties; track s.id) {
                      <li data-testid="specialty-chip">
                        <clg-badge [tone]="s.active ? 'info' : 'neutral'">{{ name(s) }}</clg-badge>
                      </li>
                    } @empty {
                      <li class="text-ink-500">—</li>
                    }
                  </ul>
                </dd>
              </div>
            </dl>
            <div class="flex flex-wrap items-center gap-2 border-t border-ink-200 px-4 py-3">
              <a
                clgButton
                data-testid="edit-center"
                [routerLink]="['centers', c.id]"
                [attr.aria-label]="'organizations.centers.editNamed' | transloco: { name: name(c) }"
              >
                {{ 'organizations.centers.edit' | transloco }}
              </a>
              <button
                clgButton
                type="button"
                class="ms-auto"
                data-testid="toggle-center"
                [variant]="c.active ? 'danger' : 'secondary'"
                [disabled]="busy() === c.id"
                (click)="toggle(c)"
              >
                {{
                  (c.active
                    ? 'organizations.centers.deactivate'
                    : 'organizations.centers.reactivate'
                  ) | transloco
                }}
              </button>
            </div>
            @if (rowErrors()[c.id]; as message) {
              <div class="px-4 pb-4">
                <clg-alert data-testid="row-error">{{ message }}</clg-alert>
              </div>
            }
          </li>
        }
      </ul>
      <clg-pagination
        [page]="page()"
        [size]="size()"
        [totalElements]="totalElements()"
        [totalPages]="totalPages()"
        [disabled]="loading()"
        (pageChange)="go($event)"
        (sizeChange)="resize($event)"
      />
    }
  `,
})
export class OrgCentersTab implements OnInit {
  private readonly setup = inject(OrgSetupApi);
  private readonly errors = inject(WriteErrors);
  private readonly confirm = inject(ClgConfirmService);
  private readonly language = inject(LanguageService);

  readonly orgId = input.required<string>();

  private readonly api = computed<CentersBackend>(() => this.setup.centers(this.orgId()));
  protected readonly loading = signal(false);
  protected readonly centers = signal<Center[]>([]);
  protected readonly page = signal(0);
  protected readonly size = signal(20);
  protected readonly totalElements = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly busy = signal<string | null>(null);
  /** Messages under a row, e.g. center.has-active-doctors (R-5). */
  protected readonly rowErrors = signal<Readonly<Record<string, string>>>({});

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api()
      .list(this.page(), this.size())
      .subscribe({
        next: (result) => {
          this.centers.set(result.content);
          this.totalElements.set(result.totalElements);
          this.totalPages.set(result.totalPages);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected go(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected resize(size: number): void {
    this.size.set(size);
    this.page.set(0);
    this.load();
  }

  protected name(item: { nameAr: string; nameEn: string }): string {
    return localName(item, this.language.language());
  }

  protected date(iso: string): string {
    return formatDate(iso, this.language.language());
  }

  protected toggle(center: Center): void {
    if (!center.active) {
      this.setActive(center, true);
      return;
    }
    this.confirm
      .ask({
        titleKey: 'organizations.centers.deactivateDialog.title',
        messageKey: 'organizations.centers.deactivateDialog.message',
        confirmKey: 'organizations.centers.deactivateDialog.confirm',
        params: { name: this.name(center) },
        danger: true,
      })
      .subscribe((ok) => ok && this.setActive(center, false));
  }

  private setActive(center: Center, active: boolean): void {
    const api = this.api();
    const call = active ? api.reactivate(center.id) : api.deactivate(center.id);
    this.setRowError(center.id, null);
    this.busy.set(center.id);
    call.subscribe({
      next: (saved) => {
        this.busy.set(null);
        this.centers.update((list) => list.map((c) => (c.id === saved.id ? saved : c)));
      },
      error: (error: unknown) => {
        this.busy.set(null);
        // R-5 (center.has-active-doctors) and other refusals are shown under the row.
        const result = this.errors.handle(error, { inline: true });
        if (result.message) {
          this.setRowError(center.id, result.message);
        }
      },
    });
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
