import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
} from '@clingrove/ui';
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
  imports: [
    TranslocoPipe,
    RouterLink,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    ClgAlert,
    ClgBadge,
    ClgButton,
    ClgEmptyState,
    ClgPageHeader,
    ClgProgressBar,
    LicenseBadge,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.centers.title" />

      <div class="flex flex-wrap items-center gap-3" data-testid="list-toolbar">
        <a clgButton variant="primary" class="ms-auto" routerLink="new" data-testid="new-center">
          {{ 'admin.centers.new' | transloco }}
        </a>
      </div>

      @if (loading() && centers().length === 0) {
        <ul class="grid gap-4 xl:grid-cols-2" aria-hidden="true" data-testid="list-skeleton">
          @for (row of skeletonRows; track row) {
            <li
              class="flex flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-5 shadow-sm"
            >
              <div
                class="h-4 w-48 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
              ></div>
              <div
                class="h-3 w-32 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
              ></div>
              <div
                class="h-3 w-64 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
              ></div>
            </li>
          }
        </ul>
      } @else {
        @if (loading()) {
          <clg-progress-bar />
        }
        @if (centers().length === 0) {
          <clg-empty-state titleKey="admin.centers.empty">
            <a clgButton variant="primary" class="mt-2" routerLink="new">
              {{ 'admin.centers.new' | transloco }}
            </a>
          </clg-empty-state>
        } @else {
          <ul class="grid items-start gap-4 xl:grid-cols-2">
            @for (c of centers(); track c.id) {
              <li
                class="relative flex flex-col rounded-lg border border-ink-200 bg-surface shadow-sm transition-colors hover:border-forest-300"
                data-testid="center-row"
              >
                <div class="flex items-start gap-3 p-4 pb-3 md:px-5">
                  <div class="flex min-w-0 flex-1 flex-col gap-1">
                    <h3>
                      <!-- The name opens Edit; the link covers the whole card. -->
                      <a
                        class="text-lg leading-snug font-semibold text-forest-800 underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-forest-700"
                        [class.text-ink-600]="!c.active"
                        data-testid="edit-center"
                        [routerLink]="c.id"
                        >{{ name(c) }}</a
                      >
                    </h3>
                    <span class="text-sm text-ink-600">
                      {{ name(c.governorate) }} · {{ c.city }}
                    </span>
                  </div>
                  <clg-badge
                    class="mt-1"
                    [tone]="c.active ? 'success' : 'neutral'"
                    data-testid="center-status"
                  >
                    {{ (c.active ? 'admin.status.active' : 'admin.status.inactive') | transloco }}
                  </clg-badge>
                  <!-- Above the card link, so it opens its own menu. -->
                  <button
                    type="button"
                    class="relative z-10 -my-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700 aria-expanded:bg-ink-100"
                    data-testid="row-actions"
                    [attr.aria-label]="'admin.moreActions' | transloco: { name: name(c) }"
                    [cdkMenuTriggerFor]="rowMenu"
                    [cdkMenuTriggerData]="{ $implicit: c.id }"
                    [cdkMenuPosition]="menuPosition"
                  >
                    <svg class="size-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path
                        d="M3 10a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Zm5.5 0a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0ZM15.5 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"
                      />
                    </svg>
                  </button>
                </div>

                <dl class="flex flex-col gap-3 border-t border-ink-200 px-4 py-3 text-sm md:px-5">
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <dt class="w-32 shrink-0 text-ink-600">
                      {{ 'admin.fields.mohLicenseExpiry' | transloco }}
                    </dt>
                    <dd class="flex flex-wrap items-center gap-2 font-medium text-ink-900">
                      <span>{{ day(c.mohLicenseExpiry) }}</span>
                      <app-license-badge
                        [expiry]="c.mohLicenseExpiry"
                        [expired]="c.licenseExpired"
                      />
                    </dd>
                  </div>
                  <div class="flex flex-wrap items-start gap-x-3 gap-y-1">
                    <dt class="w-32 shrink-0 pt-0.5 text-ink-600">
                      {{ 'admin.fields.centerSpecialties' | transloco }}
                    </dt>
                    <dd class="min-w-0 flex-1">
                      <ul class="flex flex-wrap gap-1.5">
                        @for (s of c.specialties; track s.id) {
                          <li data-testid="specialty-chip">
                            <clg-badge
                              [tone]="s.active ? 'info' : 'neutral'"
                              [class.line-through]="!s.active"
                            >
                              {{ name(s) }}
                            </clg-badge>
                          </li>
                        } @empty {
                          <li class="text-ink-500">—</li>
                        }
                      </ul>
                    </dd>
                  </div>
                </dl>

                @if (rowErrors()[c.id]; as message) {
                  <div class="relative z-10 px-4 pb-4 md:px-5">
                    <clg-alert data-testid="row-error">{{ message }}</clg-alert>
                  </div>
                }
              </li>
            }
          </ul>

          @if (totalPages() > 1) {
            <nav class="flex items-center justify-end gap-3 text-sm">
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
      }
    </section>

    <!-- Gets the center id only: the menu reads the current center each time it opens. -->
    <ng-template #rowMenu let-id>
      @if (rowById(id); as c) {
        <div
          cdkMenu
          class="flex w-56 flex-col rounded-lg border border-ink-200 bg-surface p-1.5 shadow-lg"
          data-testid="row-menu"
        >
          <button
            type="button"
            cdkMenuItem
            class="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            [class.text-danger-700]="c.active"
            [class.text-ink-800]="!c.active"
            data-testid="toggle-center"
            [cdkMenuItemDisabled]="busy() === c.id"
            (cdkMenuItemTriggered)="toggle(c)"
          >
            {{ (c.active ? 'admin.centers.deactivate' : 'admin.centers.reactivate') | transloco }}
          </button>
        </div>
      }
    </ng-template>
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
  protected readonly skeletonRows = [1, 2, 3, 4];
  /** The card menu opens under its button, aligned to the end edge. */
  protected readonly menuPosition: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
  ];

  protected rowById(id: string): Center | undefined {
    return this.centers().find((c) => c.id === id);
  }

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
