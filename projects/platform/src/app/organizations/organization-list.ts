import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBadge,
  ClgButton,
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
    ClgInput,
    ClgPageHeader,
    ClgProgressBar,
    ClgSelect,
    ClgTable,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-6xl flex-col gap-6">
      <clg-page-header
        eyebrowKey="organizations.list.productLabel"
        titleKey="organizations.list.title"
      >
        <a
          clgButton
          clgPageHeaderActions
          variant="primary"
          routerLink="/organizations/new"
          data-testid="new-organization"
        >
          {{ 'organizations.list.new' | transloco }}
        </a>
      </clg-page-header>

      <div
        class="grid gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm sm:grid-cols-[1fr_16rem]"
      >
        <clg-input
          type="text"
          labelKey="organizations.list.search"
          data-testid="search"
          [formControl]="search"
        />
        <clg-select
          labelKey="organizations.list.status"
          placeholderKey="organizations.list.allStatuses"
          data-testid="status-filter"
          [options]="statusOptions"
          [formControl]="status"
        />
      </div>

      @if (organizations.isLoading()) {
        <clg-progress-bar />
      }
      @if (organizations.hasValue()) {
        @let page = organizations.value();
        <clg-table
          emptyKey="organizations.list.empty"
          [columns]="columns"
          [rows]="page.content"
          [trackBy]="trackById"
        >
          <ng-template #cell let-row let-column="column">
            @switch (column.key) {
              @case ('legalNameEn') {
                <a
                  class="font-medium text-forest-700 hover:underline"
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

        @if (page.totalPages > 1) {
          <nav
            class="flex flex-wrap items-center justify-center gap-3 text-sm text-ink-700"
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
    { key: 'commercialRegistrationNo', headerKey: 'organizations.fields.commercialRegistrationNo' },
    { key: 'subscriptionPlan', headerKey: 'organizations.fields.subscriptionPlan' },
    { key: 'status', headerKey: 'organizations.fields.status' },
    { key: 'orgAdminLoginStatus', headerKey: 'organizations.fields.inviteStatus' },
    { key: 'createdAt', headerKey: 'organizations.fields.createdAt' },
  ];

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

  protected readonly statusTone = statusTone;
  protected readonly inviteTone = inviteTone;
  protected readonly trackById = (row: OrganizationSummary) => row.id;

  protected date(iso: string): string {
    return formatDate(iso, this.language.language());
  }
}
