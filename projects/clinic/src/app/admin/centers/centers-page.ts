import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgEmptyState, ClgProgressBar } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AdminCentersApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import { Center } from '../admin.models';
import { formatDay, localName } from '../format';
import { LicenseBadge } from './license-badge';

const PAGE_SIZE = 20;

/** Org Admin: centers (LLD-TA-01 §5.3, UC-6). Never deleted: deactivated and reactivated. */
@Component({
  selector: 'app-centers-page',
  imports: [TranslocoPipe, RouterLink, ClgButton, ClgEmptyState, ClgProgressBar, LicenseBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-5xl flex-col gap-6">
      <header class="flex flex-wrap items-center gap-3">
        <h2 class="flex-1 text-2xl font-semibold text-slate-800">
          {{ 'admin.centers.title' | transloco }}
        </h2>
        <a clgButton routerLink="new" data-testid="new-center">
          {{ 'admin.centers.new' | transloco }}
        </a>
      </header>
      @if (loading()) {
        <clg-progress-bar />
      }
      @if (!loading() && centers().length === 0) {
        <clg-empty-state titleKey="admin.centers.empty" />
      } @else {
        <ul class="flex flex-col gap-3">
          @for (c of centers(); track c.id) {
            <li
              class="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4"
              [class.opacity-70]="!c.active"
              data-testid="center-row"
            >
              <div class="flex flex-wrap items-start gap-3">
                <div class="flex flex-1 flex-col gap-0.5">
                  <span class="font-semibold text-slate-800">{{ name(c) }}</span>
                  <span class="text-sm text-slate-600">
                    {{ name(c.governorate) }} · {{ c.city }}
                  </span>
                </div>
                <span
                  class="rounded-full px-2 py-0.5 text-xs font-medium"
                  [class]="c.active ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-600'"
                  data-testid="center-status"
                >
                  {{ (c.active ? 'admin.status.active' : 'admin.status.inactive') | transloco }}
                </span>
                <a
                  class="text-sm text-teal-800 hover:underline"
                  data-testid="edit-center"
                  [routerLink]="c.id"
                >
                  {{ 'admin.actions.edit' | transloco }}
                </a>
                <button
                  type="button"
                  class="text-sm hover:underline"
                  [class]="c.active ? 'text-red-700' : 'text-teal-800'"
                  data-testid="toggle-center"
                  [disabled]="busy() === c.id"
                  (click)="toggle(c)"
                >
                  {{
                    (c.active ? 'admin.centers.deactivate' : 'admin.centers.reactivate') | transloco
                  }}
                </button>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                <span>{{ 'admin.fields.mohLicenseExpiry' | transloco }}:</span>
                <span>{{ day(c.mohLicenseExpiry) }}</span>
                <app-license-badge [expiry]="c.mohLicenseExpiry" [expired]="c.licenseExpired" />
              </div>
              <ul
                class="flex flex-wrap gap-2"
                [attr.aria-label]="'admin.fields.centerSpecialties' | transloco"
              >
                @for (s of c.specialties; track s.id) {
                  <li
                    class="rounded-full border px-2 py-0.5 text-xs"
                    [class]="
                      s.active
                        ? 'border-teal-200 bg-teal-50 text-teal-900'
                        : 'border-slate-200 text-slate-400 line-through'
                    "
                    data-testid="specialty-chip"
                  >
                    {{ name(s) }}
                  </li>
                }
              </ul>
              @if (rowErrors()[c.id]; as message) {
                <p
                  class="rounded-md border-s-4 border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-900"
                  role="alert"
                  data-testid="row-error"
                >
                  {{ message }}
                </p>
              }
            </li>
          }
        </ul>
        @if (totalPages() > 1) {
          <nav class="flex items-center justify-center gap-3 text-sm">
            <button clgButton type="button" [disabled]="page() === 0" (click)="go(page() - 1)">
              {{ 'admin.previous' | transloco }}
            </button>
            <span>{{ 'admin.page' | transloco: { page: page() + 1, total: totalPages() } }}</span>
            <button
              clgButton
              type="button"
              [disabled]="page() + 1 >= totalPages()"
              (click)="go(page() + 1)"
            >
              {{ 'admin.next' | transloco }}
            </button>
          </nav>
        }
      }
    </section>
  `,
})
export class CentersPage {
  private readonly api = inject(AdminCentersApi);
  private readonly errors = inject(AdminErrors);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(false);
  protected readonly centers = signal<Center[]>([]);
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly busy = signal<string | null>(null);
  /** Messages under a row, e.g. center.has-active-doctors (R-5). */
  protected readonly rowErrors = signal<Readonly<Record<string, string>>>({});
  private readonly lang = computed(() => this.language.language());

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.list(this.page(), PAGE_SIZE).subscribe({
      next: (result) => {
        this.centers.set(result.content);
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

  protected name(item: { nameAr: string; nameEn: string }): string {
    return localName(item, this.lang());
  }

  protected day(iso: string): string {
    return formatDay(iso, this.lang());
  }

  protected toggle(center: Center): void {
    const call = center.active ? this.api.deactivate(center.id) : this.api.reactivate(center.id);
    this.setRowError(center.id, null);
    this.busy.set(center.id);
    call.subscribe({
      next: (saved) => {
        this.busy.set(null);
        this.centers.update((list) => list.map((c) => (c.id === saved.id ? saved : c)));
      },
      error: (error: unknown) => {
        this.busy.set(null);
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
