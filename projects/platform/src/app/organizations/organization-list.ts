import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBadge,
  ClgButton,
  ClgEmptyState,
  ClgInput,
  ClgPageHeader,
  ClgProgressBar,
  ClgSelect,
  ClgSelectOption,
  ClgTable,
  ClgTableColumn,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';

import { formatDate } from './format';
import { OrganizationsApi } from './organizations-api';
import { ORG_STATUSES, OrgStatus, OrganizationSummary } from './organizations.models';
import { inviteTone, statusTone } from './tones';

export const PAGE_SIZE = 20;

/** Organizations registry (LLD-TA-01 §14.1): table, status filter, name search, pages. */
@Component({
  selector: 'app-organization-list',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ClgBadge,
    ClgButton,
    ClgEmptyState,
    ClgInput,
    ClgPageHeader,
    ClgProgressBar,
    ClgSelect,
    ClgTable,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header
        eyebrowKey="organizations.list.productLabel"
        titleKey="organizations.list.title"
      />

      <div class="flex flex-wrap items-end gap-3" data-testid="list-toolbar">
        <div class="relative w-full sm:w-96 [&_input]:ps-9">
          <clg-input
            type="text"
            labelKey="organizations.list.search"
            data-testid="search"
            [formControl]="search"
          />
          <svg
            class="pointer-events-none absolute start-3 bottom-2.5 size-4 text-ink-500"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
              clip-rule="evenodd"
            />
          </svg>
        </div>
        <clg-select
          class="w-full sm:w-56"
          labelKey="organizations.list.status"
          placeholderKey="organizations.list.allStatuses"
          data-testid="status-filter"
          [options]="statusOptions"
          [formControl]="status"
        />
        <!-- The list's main action sits next to the list it adds to, after the filters. -->
        <div class="ms-auto flex items-center gap-4">
          @if (organizations.hasValue() && organizations.value().totalElements > 0) {
            <p class="text-sm text-ink-600" data-testid="result-count">
              {{
                'organizations.list.count'
                  | transloco: { count: organizations.value().totalElements }
              }}
            </p>
          }
          <a
            clgButton
            variant="primary"
            routerLink="/organizations/new"
            data-testid="new-organization"
          >
            {{ 'organizations.list.new' | transloco }}
          </a>
        </div>
      </div>

      @if (organizations.isLoading()) {
        <clg-progress-bar />
        @if (!organizations.hasValue()) {
          <div
            class="flex flex-col divide-y divide-ink-200 rounded-lg border border-ink-200 bg-surface shadow-sm"
            aria-hidden="true"
            data-testid="list-skeleton"
          >
            <div class="h-10 rounded-t-lg bg-ink-50"></div>
            @for (row of skeletonRows; track row) {
              <div class="flex items-center gap-6 px-4 py-3.5">
                <div
                  class="h-3 w-1/4 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
                ></div>
                <div
                  class="h-3 w-1/6 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
                ></div>
                <div
                  class="h-3 w-1/12 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
                ></div>
                <div
                  class="h-3 w-1/12 animate-pulse rounded-full bg-ink-100 motion-reduce:animate-none"
                ></div>
                <div
                  class="ms-auto h-3 w-1/12 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
                ></div>
              </div>
            }
          </div>
        }
      }
      @if (organizations.hasValue()) {
        @let page = organizations.value();
        @if (page.content.length === 0) {
          @if (hasFilters()) {
            <clg-empty-state titleKey="organizations.list.noMatches" data-testid="no-matches">
              <button
                type="button"
                clgButton
                class="mt-2"
                data-testid="clear-filters"
                (click)="clearFilters()"
              >
                {{ 'organizations.list.clearFilters' | transloco }}
              </button>
            </clg-empty-state>
          } @else {
            <clg-empty-state titleKey="organizations.list.empty">
              <a clgButton variant="primary" class="mt-2" routerLink="/organizations/new">
                {{ 'organizations.list.new' | transloco }}
              </a>
            </clg-empty-state>
          }
        } @else {
          <clg-table
            emptyKey="organizations.list.empty"
            [columns]="columns"
            [rows]="page.content"
            [trackBy]="trackById"
          >
            <ng-template #cell let-row let-column="column">
              @switch (column.key) {
                @case ('legalNameEn') {
                  <!-- The link covers the whole row (after:inset-0 on a relative <tr>): click anywhere. -->
                  <a
                    class="font-semibold text-forest-700 underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-forest-700"
                    [routerLink]="['/organizations', row.id]"
                  >
                    {{ ar() ? row.legalNameAr : row.legalNameEn }}
                  </a>
                }
                @case ('commercialRegistrationNo') {
                  <span dir="ltr">{{ row.commercialRegistrationNo }}</span>
                }
                @case ('subscriptionPlan') {
                  {{ 'organizations.plan.' + row.subscriptionPlan | transloco }}
                }
                @case ('status') {
                  <clg-badge [tone]="statusTone(row.status)">
                    {{ 'organizations.status.' + row.status | transloco }}
                  </clg-badge>
                }
                @case ('orgAdminLoginStatus') {
                  <clg-badge [tone]="inviteTone(row.orgAdminLoginStatus)">
                    {{ 'organizations.invite.' + (row.orgAdminLoginStatus ?? 'NONE') | transloco }}
                  </clg-badge>
                }
                @case ('createdAt') {
                  {{ date(row.createdAt) }}
                }
              }
            </ng-template>
          </clg-table>
        }

        @if (page.totalPages > 1) {
          <nav
            class="flex flex-wrap items-center justify-end gap-3 text-sm text-ink-700"
            data-testid="pagination"
          >
            <button
              type="button"
              clgButton
              [disabled]="page.page === 0"
              (click)="pageIndex.set(page.page - 1)"
            >
              {{ 'organizations.list.previous' | transloco }}
            </button>
            <span>
              {{
                'organizations.list.page'
                  | transloco: { page: page.page + 1, total: page.totalPages }
              }}
            </span>
            <button
              type="button"
              clgButton
              [disabled]="page.page + 1 >= page.totalPages"
              (click)="pageIndex.set(page.page + 1)"
            >
              {{ 'organizations.list.next' | transloco }}
            </button>
          </nav>
        }
      }
    </section>
  `,
})
export class OrganizationList {
  private readonly api = inject(OrganizationsApi);
  private readonly language = inject(LanguageService);

  protected readonly ar = computed(() => this.language.language() === 'ar');
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly status = new FormControl<OrgStatus | ''>('', { nonNullable: true });
  protected readonly pageIndex = signal(0);

  private readonly query = toSignal(
    this.search.valueChanges.pipe(
      debounceTime(300),
      map((q) => q.trim()),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );
  private readonly statusValue = toSignal(this.status.valueChanges, { initialValue: '' as const });

  protected readonly statusOptions: ClgSelectOption[] = ORG_STATUSES.map((s) => ({
    value: s,
    labelKey: `organizations.status.${s}`,
  }));
  protected readonly columns: ClgTableColumn<OrganizationSummary>[] = [
    { key: 'legalNameEn', headerKey: 'organizations.fields.name' },
    {
      key: 'commercialRegistrationNo',
      headerKey: 'organizations.fields.commercialRegistrationNo',
      nowrap: true,
    },
    { key: 'subscriptionPlan', headerKey: 'organizations.fields.subscriptionPlan', nowrap: true },
    { key: 'status', headerKey: 'organizations.fields.status', nowrap: true },
    { key: 'orgAdminLoginStatus', headerKey: 'organizations.fields.inviteStatus', nowrap: true },
    { key: 'createdAt', headerKey: 'organizations.fields.createdAt', align: 'end', nowrap: true },
  ];
  /** Placeholder rows while the first page loads. */
  protected readonly skeletonRows = [1, 2, 3, 4, 5];

  protected readonly organizations = rxResource({
    params: () => ({
      q: this.query(),
      status: this.statusValue() || null,
      page: this.pageIndex(),
      size: PAGE_SIZE,
    }),
    stream: ({ params }) => this.api.list(params),
  });

  constructor() {
    // A new filter starts again at the first page.
    this.search.valueChanges.subscribe(() => this.pageIndex.set(0));
    this.status.valueChanges.subscribe(() => this.pageIndex.set(0));
  }

  /** A search or status filter is set: an empty page means "no matches", not "no organizations". */
  protected readonly hasFilters = computed(() => !!this.query() || !!this.statusValue());

  protected clearFilters(): void {
    this.search.setValue('');
    this.status.setValue('');
  }

  protected readonly statusTone = statusTone;
  protected readonly inviteTone = inviteTone;
  protected readonly trackById = (row: OrganizationSummary) => row.id;

  protected date(iso: string): string {
    return formatDate(iso, this.language.language());
  }
}
