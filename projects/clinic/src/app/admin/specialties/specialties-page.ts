import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgAlert, ClgBadge, ClgEmptyState, ClgPageHeader, ClgProgressBar } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AdminSpecialtiesApi } from '../admin-api';
import { Specialty } from '../admin.models';

/**
 * Org Admin: the organization's specialties, read only (LLD-TA-01 §14.2, CLG-232). Clingrove
 * adds and changes them from the platform app.
 */
@Component({
  selector: 'app-specialties-page',
  imports: [TranslocoPipe, ClgAlert, ClgBadge, ClgEmptyState, ClgPageHeader, ClgProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.specialties.title" />

      <clg-alert tone="warning" data-testid="contact-note">
        {{ 'admin.contactClingrove' | transloco }}
      </clg-alert>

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
                class="h-5 w-14 animate-pulse rounded-full bg-ink-100 motion-reduce:animate-none"
              ></div>
            </li>
          }
        </ul>
      } @else {
        @if (loading()) {
          <clg-progress-bar />
        }
        @if (specialties().length === 0) {
          <clg-empty-state titleKey="admin.specialties.empty" />
        } @else {
          <ul
            class="flex flex-col divide-y divide-ink-200 overflow-hidden rounded-lg border border-ink-200 bg-surface shadow-sm"
          >
            @for (s of specialties(); track s.id) {
              <li
                class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
                data-testid="specialty-row"
              >
                <div class="flex min-w-0 flex-1 flex-col">
                  <span
                    class="font-semibold text-forest-800"
                    [class.text-ink-600]="!s.active"
                    data-testid="specialty-name"
                    >{{ ar() ? s.nameAr : s.nameEn }}</span
                  >
                  <span
                    class="text-sm text-ink-600"
                    [attr.lang]="ar() ? 'en' : 'ar'"
                    data-testid="specialty-other-name"
                  >
                    {{ ar() ? s.nameEn : s.nameAr }}
                  </span>
                </div>
                <clg-badge [tone]="s.active ? 'success' : 'neutral'" data-testid="specialty-status">
                  {{ (s.active ? 'admin.status.active' : 'admin.status.inactive') | transloco }}
                </clg-badge>
              </li>
            }
          </ul>
        }
      }
    </section>
  `,
})
export class SpecialtiesPage {
  private readonly api = inject(AdminSpecialtiesApi);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(false);
  protected readonly specialties = signal<Specialty[]>([]);

  protected readonly skeletonRows = [1, 2, 3, 4];
  protected readonly ar = () => this.language.language() === 'ar';

  constructor() {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (list) => {
        this.specialties.set(list);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
