import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgButton,
  ClgInput,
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

export const PAGE_SIZE = 20;

/** Organizations registry (LLD-TA-01 §14.1): table, status filter, name search, pages. */
@Component({
  selector: 'app-organization-list',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ClgButton,
    ClgInput,
    ClgProgressBar,
    ClgSelect,
    ClgTable,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-6xl flex-col gap-6">
      <header class="flex flex-wrap items-center gap-4">
        <h2 class="flex-1 text-2xl font-semibold text-slate-800">
          {{ 'organizations.list.title' | transloco }}
        </h2>
        <a
          clgButton
          routerLink="/organizations/new"
          class="bg-teal-700 text-white hover:bg-teal-800"
          data-testid="new-organization"
        >
          {{ 'organizations.list.new' | transloco }}
        </a>
      </header>

      <div class="grid gap-4 sm:grid-cols-[1fr_16rem]">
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
                <a class="text-teal-800 hover:underline" [routerLink]="['/organizations', row.id]">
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
                {{ 'organizations.status.' + row.status | transloco }}
              }
              @case ('orgAdminLoginStatus') {
                {{ 'organizations.invite.' + (row.orgAdminLoginStatus ?? 'NONE') | transloco }}
              }
              @case ('createdAt') {
                {{ date(row.createdAt) }}
              }
            }
          </ng-template>
        </clg-table>

        @if (page.totalPages > 1) {
          <nav class="flex items-center gap-3 text-sm" data-testid="pagination">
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

  protected readonly trackById = (row: OrganizationSummary) => row.id;

  protected date(iso: string): string {
    return formatDate(iso, this.language.language());
  }
}
