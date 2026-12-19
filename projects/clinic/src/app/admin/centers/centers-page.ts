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
import { Center } from '../admin.models';
import { formatDay, localName } from '../format';
import { LicenseBadge } from './license-badge';

const PAGE_SIZE = 20;

/**
 * Org Admin: centers (LLD-TA-01 §5.3, §14.2, UC-6). Edit only: Clingrove creates, deactivates
 * and reactivates centers from the platform app (CLG-232).
 */
@Component({
  selector: 'app-centers-page',
  imports: [
    TranslocoPipe,
    RouterLink,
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

      <clg-alert tone="warning" data-testid="contact-note">
        {{ 'admin.contactClingrove' | transloco }}
      </clg-alert>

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
          <clg-empty-state titleKey="admin.centers.empty" />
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
  `,
})
export class CentersPage {
  private readonly api = inject(AdminCentersApi);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(false);
  protected readonly centers = signal<Center[]>([]);
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  private readonly lang = computed(() => this.language.language());
  protected readonly skeletonRows = [1, 2, 3, 4];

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
}
