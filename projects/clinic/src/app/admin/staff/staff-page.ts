import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBadge,
  ClgBadgeTone,
  ClgButton,
  ClgDialogService,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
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
  imports: [TranslocoPipe, ClgBadge, ClgButton, ClgEmptyState, ClgPageHeader, ClgProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-6xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.staff.title">
        <button
          clgButton
          clgPageHeaderActions
          variant="primary"
          type="button"
          data-testid="new-staff"
          (click)="create()"
        >
          {{ 'admin.staff.new' | transloco }}
        </button>
      </clg-page-header>
      <p class="text-sm text-ink-600">{{ 'admin.staff.hint' | transloco }}</p>

      @if (loading()) {
        <clg-progress-bar />
      }
      @if (!loading() && staff().length === 0) {
        <clg-empty-state titleKey="admin.staff.empty" />
      } @else {
        <div class="overflow-x-auto rounded-lg border border-ink-200 bg-surface shadow-sm">
          <table class="w-full text-sm">
            <thead class="bg-ink-50 text-ink-700">
              <tr>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.staff.fields.name' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.staff.fields.centers' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.doctors.fields.loginStatus' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 text-start font-semibold">
                  {{ 'admin.fields.status' | transloco }}
                </th>
                <th class="px-3 py-2">
                  <span class="sr-only">{{ 'admin.staff.actions' | transloco }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              @for (s of staff(); track s.id) {
                <tr
                  class="border-t border-ink-200 align-top hover:bg-forest-50/60"
                  [class.opacity-70]="!s.active"
                  data-testid="staff-row"
                >
                  <td class="px-3 py-2 font-medium text-ink-900" data-testid="staff-name">
                    {{ lang() === 'ar' ? s.fullNameAr : s.fullNameEn }}
                  </td>
                  <td class="px-3 py-2" data-testid="staff-centers">{{ centerNames(s) }}</td>
                  <td class="px-3 py-2">
                    <clg-badge [tone]="badge(s.loginStatus)" data-testid="login-status">
                      {{ 'admin.doctors.login.' + s.loginStatus | transloco }}
                    </clg-badge>
                  </td>
                  <td class="px-3 py-2">
                    <clg-badge [tone]="s.active ? 'success' : 'neutral'">
                      {{ (s.active ? 'admin.status.active' : 'admin.status.inactive') | transloco }}
                    </clg-badge>
                  </td>
                  <td class="px-3 py-2">
                    <div class="flex flex-wrap justify-end gap-x-3 gap-y-1">
                      @if (s.active) {
                        <button
                          type="button"
                          class="font-medium text-forest-700 hover:underline"
                          data-testid="edit-staff"
                          (click)="edit(s)"
                        >
                          {{ 'admin.actions.edit' | transloco }}
                        </button>
                        <button
                          type="button"
                          class="font-medium text-forest-700 hover:underline"
                          data-testid="staff-centers-button"
                          (click)="assign(s)"
                        >
                          {{ 'admin.staff.centersButton' | transloco }}
                        </button>
                      }
                      @if (s.active && s.loginStatus !== 'DISABLED') {
                        <button
                          type="button"
                          class="font-medium text-forest-700 hover:underline"
                          data-testid="resend-invite"
                          [disabled]="busy() === s.id"
                          (click)="resendInvite(s)"
                        >
                          {{ 'admin.doctors.resendInvite' | transloco }}
                        </button>
                      }
                      <button
                        type="button"
                        class="font-medium hover:underline"
                        [class]="s.active ? 'text-danger-700' : 'text-forest-700'"
                        data-testid="toggle-staff"
                        [disabled]="busy() === s.id"
                        (click)="toggle(s)"
                      >
                        {{
                          (s.active ? 'admin.staff.deactivate' : 'admin.staff.reactivate')
                            | transloco
                        }}
                      </button>
                    </div>
                    @if (rowErrors()[s.id]; as message) {
                      <p
                        class="mt-2 rounded-md border-s-4 border-gold-500 bg-gold-50 px-3 py-2 text-ink-900"
                        role="alert"
                        data-testid="row-error"
                      >
                        {{ message }}
                      </p>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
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
