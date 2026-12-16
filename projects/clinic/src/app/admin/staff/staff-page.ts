import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgBadgeTone,
  ClgButton,
  ClgDialogService,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
  ClgTable,
  ClgTableColumn,
  ToastService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';

import { AdminCentersApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import { Center, LoginStatus, StaffDetail, StaffItem } from '../admin.models';
import { localName } from '../format';
import { StaffApi } from '../staff-api';
import {
  DeactivateStaffDialog,
  StaffCentersDialog,
  StaffDialogData,
  StaffFormDialog,
} from './staff-dialogs';

const PAGE_SIZE = 20;

const LOGIN_BADGES: Readonly<Record<LoginStatus, ClgBadgeTone>> = {
  PENDING: 'warning',
  INVITED: 'info',
  FAILED: 'danger',
  DISABLED: 'neutral',
};

/**
 * Org Admin: receptionists (LLD-PAT-03 §6, §7): list, create, edit, centers, deactivate,
 * resend invite. The list never shows email or mobile; never deleted.
 */
@Component({
  selector: 'app-staff-page',
  imports: [
    TranslocoPipe,
    ClgBadge,
    ClgButton,
    ClgEmptyState,
    ClgPageHeader,
    ClgProgressBar,
    ClgAlert,
    ClgTable,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.staff.title" />

      <div class="flex flex-wrap items-center gap-3" data-testid="list-toolbar">
        <p class="max-w-2xl text-sm text-ink-600">{{ 'admin.staff.hint' | transloco }}</p>
        <button
          clgButton
          variant="primary"
          type="button"
          class="ms-auto"
          data-testid="new-staff"
          (click)="create()"
        >
          {{ 'admin.staff.new' | transloco }}
        </button>
      </div>

      @if (loading() && staff().length === 0) {
        <div
          class="overflow-hidden rounded-lg border border-ink-200 bg-surface shadow-sm"
          aria-hidden="true"
          data-testid="list-skeleton"
        >
          <div class="h-10 border-b border-ink-200 bg-ink-50"></div>
          @for (row of skeletonRows; track row) {
            <div
              class="flex items-center gap-6 border-t border-ink-200 px-4 py-3.5 first:border-t-0"
            >
              <div
                class="h-3 w-40 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
              ></div>
              <div
                class="h-3 w-32 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
              ></div>
              <div
                class="h-3 flex-1 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
              ></div>
            </div>
          }
        </div>
      } @else {
        @if (loading()) {
          <clg-progress-bar />
        }
        @if (staff().length === 0) {
          <clg-empty-state titleKey="admin.staff.empty">
            <button type="button" clgButton variant="primary" class="mt-2" (click)="create()">
              {{ 'admin.staff.new' | transloco }}
            </button>
          </clg-empty-state>
        } @else {
          <clg-table [columns]="columns" [rows]="staff()" [trackBy]="trackById">
            <ng-template #cell let-s let-column="column">
              @switch (column.key) {
                @case ('fullNameEn') {
                  <span class="flex flex-col gap-1.5" data-testid="staff-row">
                    @if (s.active) {
                      <!-- The name opens Edit; the button covers the whole row. -->
                      <button
                        type="button"
                        class="text-start font-semibold text-forest-700 underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-forest-700"
                        data-testid="edit-staff"
                        (click)="edit(s)"
                      >
                        <span data-testid="staff-name">{{
                          lang() === 'ar' ? s.fullNameAr : s.fullNameEn
                        }}</span>
                      </button>
                    } @else {
                      <span class="font-semibold text-ink-600" data-testid="staff-name">{{
                        lang() === 'ar' ? s.fullNameAr : s.fullNameEn
                      }}</span>
                    }
                    @if (rowErrors()[s.id]; as message) {
                      <clg-alert class="relative z-10 max-w-md" data-testid="row-error">{{
                        message
                      }}</clg-alert>
                    }
                  </span>
                }
                @case ('centerIds') {
                  <span data-testid="staff-centers">{{ centerNames(s) }}</span>
                }
                @case ('loginStatus') {
                  <clg-badge [tone]="badge(s.loginStatus)" data-testid="login-status">
                    {{ 'admin.doctors.login.' + s.loginStatus | transloco }}
                  </clg-badge>
                }
                @case ('active') {
                  <clg-badge [tone]="s.active ? 'success' : 'neutral'">
                    {{ (s.active ? 'admin.status.active' : 'admin.status.inactive') | transloco }}
                  </clg-badge>
                }
                @case ('id') {
                  <!-- Above the row button, so it opens its own menu. -->
                  <button
                    type="button"
                    class="relative z-10 inline-flex size-9 items-center justify-center rounded-md text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700 aria-expanded:bg-ink-100"
                    data-testid="row-actions"
                    [attr.aria-label]="
                      'admin.moreActions'
                        | transloco: { name: lang() === 'ar' ? s.fullNameAr : s.fullNameEn }
                    "
                    [cdkMenuTriggerFor]="rowMenu"
                    [cdkMenuTriggerData]="{ $implicit: s.id }"
                    [cdkMenuPosition]="menuPosition"
                  >
                    <svg class="size-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path
                        d="M3 10a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Zm5.5 0a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0ZM15.5 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"
                      />
                    </svg>
                  </button>
                }
              }
            </ng-template>
          </clg-table>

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

    <!-- The row menu: every action but Edit, Deactivate last and set apart. -->
    <!-- Gets the row id only: the CDK keeps the data of the first opening, so the menu
         reads the current row (e.g. Reactivate right after a Deactivate). -->
    <ng-template #rowMenu let-id>
      @if (rowById(id); as s) {
        <div
          cdkMenu
          class="flex w-56 flex-col rounded-lg border border-ink-200 bg-surface p-1.5 text-ink-800 shadow-lg"
          data-testid="row-menu"
        >
          @if (s.active) {
            <button
              type="button"
              cdkMenuItem
              class="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              data-testid="staff-centers-button"
              (cdkMenuItemTriggered)="assign(s)"
            >
              {{ 'admin.staff.centersButton' | transloco }}
            </button>
          }
          @if (s.active && s.loginStatus !== 'DISABLED') {
            <button
              type="button"
              cdkMenuItem
              class="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              data-testid="resend-invite"
              [cdkMenuItemDisabled]="busy() === s.id"
              (cdkMenuItemTriggered)="resendInvite(s)"
            >
              {{ 'admin.doctors.resendInvite' | transloco }}
            </button>
          }
          @if (s.active) {
            <div class="my-1 border-t border-ink-200" role="separator"></div>
          }
          <button
            type="button"
            cdkMenuItem
            class="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            [class.text-danger-700]="s.active"
            [class.text-ink-800]="!s.active"
            data-testid="toggle-staff"
            [cdkMenuItemDisabled]="busy() === s.id"
            (cdkMenuItemTriggered)="toggle(s)"
          >
            {{ (s.active ? 'admin.staff.deactivate' : 'admin.staff.reactivate') | transloco }}
          </button>
        </div>
      }
    </ng-template>
  `,
})
export class StaffPage {
  private readonly api = inject(StaffApi);
  private readonly centersApi = inject(AdminCentersApi);
  private readonly errors = inject(AdminErrors);
  private readonly dialogs = inject(ClgDialogService);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(false);
  protected readonly staff = signal<StaffItem[]>([]);
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly busy = signal<string | null>(null);
  protected readonly rowErrors = signal<Readonly<Record<string, string>>>({});
  private readonly centers = signal<Center[]>([]);
  protected readonly lang = computed(() => this.language.language());
  protected readonly columns: readonly ClgTableColumn<StaffItem>[] = [
    { key: 'fullNameEn', headerKey: 'admin.staff.fields.name' },
    { key: 'centerIds', headerKey: 'admin.staff.fields.centers' },
    { key: 'loginStatus', headerKey: 'admin.doctors.fields.loginStatus', nowrap: true },
    { key: 'active', headerKey: 'admin.fields.status', nowrap: true },
    { key: 'id', headerKey: 'admin.staff.actions', align: 'end', hiddenHeader: true },
  ];
  protected rowById(id: string): StaffItem | undefined {
    return this.staff().find((row) => row.id === id);
  }

  protected readonly trackById = (s: StaffItem): string => s.id;
  protected readonly skeletonRows = [1, 2, 3, 4, 5];
  /** The row menu opens under its button, aligned to the end edge. */
  protected readonly menuPosition: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
  ];

  constructor() {
    this.centersApi.list(0, 100).subscribe({ next: (page) => this.centers.set(page.content) });
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.list(this.page(), PAGE_SIZE).subscribe({
      next: (result) => {
        this.staff.set(result.content);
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

  protected centerNames(staff: StaffItem): string {
    const byId = new Map(this.centers().map((c) => [c.id, c]));
    const names = staff.centerIds
      .map((id) => byId.get(id))
      .filter((c): c is Center => !!c)
      .map((c) => localName(c, this.lang()));
    return names.length ? names.join(this.lang() === 'ar' ? '، ' : ', ') : '—';
  }

  protected badge(status: LoginStatus): ClgBadgeTone {
    return LOGIN_BADGES[status];
  }

  protected create(): void {
    this.open(StaffFormDialog, { centers: this.centers() });
  }

  protected edit(staff: StaffItem): void {
    this.open(StaffFormDialog, { centers: this.centers(), staff });
  }

  protected assign(staff: StaffItem): void {
    this.open(StaffCentersDialog, { centers: this.centers(), staff });
  }

  protected toggle(staff: StaffItem): void {
    if (!staff.active) {
      this.run(staff, this.api.reactivate(staff.id));
      return;
    }
    const data: StaffDialogData = { centers: this.centers(), staff };
    this.dialogs
      .open<boolean>(DeactivateStaffDialog, { data })
      .closed.subscribe((ok) => ok && this.run(staff, this.api.deactivate(staff.id)));
  }

  protected resendInvite(staff: StaffItem): void {
    this.setRowError(staff.id, null);
    this.busy.set(staff.id);
    this.api.resendInvite(staff.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.toasts.success('admin.doctors.inviteRequested');
      },
      error: (error: unknown) => this.failed(staff, error),
    });
  }

  private open(
    component: typeof StaffFormDialog | typeof StaffCentersDialog,
    data: StaffDialogData,
  ) {
    this.dialogs
      .open<boolean>(component, { data })
      .closed.subscribe((changed) => changed && this.load());
  }

  private run(staff: StaffItem, call: Observable<StaffDetail>): void {
    this.setRowError(staff.id, null);
    this.busy.set(staff.id);
    call.subscribe({
      next: (saved) => {
        this.busy.set(null);
        const { id, fullNameAr, fullNameEn, centerIds, active, loginStatus } = saved;
        const item: StaffItem = { id, fullNameAr, fullNameEn, centerIds, active, loginStatus };
        this.staff.update((list) => list.map((s) => (s.id === id ? item : s)));
      },
      error: (error: unknown) => this.failed(staff, error),
    });
  }

  private failed(staff: StaffItem, error: unknown): void {
    this.busy.set(null);
    const result = this.errors.handle(error, { inline: true });
    if (result.message) {
      this.setRowError(staff.id, result.message);
    }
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
