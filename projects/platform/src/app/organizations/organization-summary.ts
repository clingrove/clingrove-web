import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBadge,
  ClgButton,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
  ClgSectionCard,
  NETWORK_ERROR_KEY,
  SERVER_ERROR_KEY,
  ToastService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { finalize, map } from 'rxjs';

import { formatDate } from './format';
import { OrgCentersTab } from './org-centers-tab';
import { OrgSpecialtiesTab } from './org-specialties-tab';
import { OrganizationsApi } from './organizations-api';
import { inviteTone, statusTone } from './tones';

/** The tabs under the summary; `?tab=` keeps the choice in the URL. */
export type SummaryTab = 'specialties' | 'centers';
const TABS: readonly SummaryTab[] = ['specialties', 'centers'];

/**
 * Organization summary (LLD-TA-01 §14.1): registry fields, Org Admin invite, resend, and the
 * Specialties and Centers tabs (§5.2, §5.3).
 */
@Component({
  selector: 'app-organization-summary',
  imports: [
    RouterLink,
    TranslocoPipe,
    ClgBadge,
    ClgButton,
    ClgEmptyState,
    ClgPageHeader,
    ClgProgressBar,
    ClgSectionCard,
    OrgCentersTab,
    OrgSpecialtiesTab,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="organizations.list.title" titleKey="organizations.summary.title">
        <!-- One root element per branch, so either one lands in the title slot. -->
        @if (organization.hasValue()) {
          <span clgPageHeaderTitle data-testid="org-name">
            {{ ar() ? organization.value().legalNameAr : organization.value().legalNameEn }}
          </span>
        } @else {
          <span clgPageHeaderTitle>{{ 'organizations.summary.title' | transloco }}</span>
        }
        @if (organization.hasValue()) {
          <p class="flex items-center gap-2">
            <clg-badge [tone]="statusTone(organization.value().status)" data-testid="org-status">
              {{ 'organizations.status.' + organization.value().status | transloco }}
            </clg-badge>
          </p>
        }
        <a clgButton clgPageHeaderActions variant="secondary" routerLink="/organizations">
          <svg
            class="size-4 shrink-0 rtl:rotate-180"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M17 10a.75.75 0 0 1-.75.75H5.612l4.158 3.96a.75.75 0 1 1-1.04 1.08l-5.5-5.25a.75.75 0 0 1 0-1.08l5.5-5.25a.75.75 0 1 1 1.04 1.08L5.612 9.25H16.25A.75.75 0 0 1 17 10Z"
              clip-rule="evenodd"
            />
          </svg>
          {{ 'organizations.summary.back' | transloco }}
        </a>
      </clg-page-header>

      @if (organization.hasValue()) {
        @let org = organization.value();
        @if (organization.isLoading()) {
          <clg-progress-bar />
        }
        <div class="grid items-start gap-6 xl:grid-cols-3">
          <clg-section-card class="text-sm xl:col-span-2" titleKey="organizations.summary.title">
            <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <div class="flex flex-col gap-1 sm:col-span-2">
                <dt class="text-ink-600">{{ 'organizations.fields.legalName' | transloco }}</dt>
                <dd>
                  <span class="block">{{ org.legalNameAr }}</span>
                  <span class="block text-ink-600" lang="en">{{ org.legalNameEn }}</span>
                </dd>
              </div>
              <div class="flex flex-col gap-1">
                <dt class="text-ink-600">
                  {{ 'organizations.fields.commercialRegistrationNo' | transloco }}
                </dt>
                <dd>
                  <span dir="ltr">{{ org.commercialRegistrationNo }}</span>
                </dd>
              </div>
              <div class="flex flex-col gap-1">
                <dt class="text-ink-600">{{ 'organizations.fields.governorate' | transloco }}</dt>
                <dd>{{ governorate(org.governorateCode) }}</dd>
              </div>
              <div class="flex flex-col gap-1">
                <dt class="text-ink-600">
                  {{ 'organizations.fields.subscriptionPlan' | transloco }}
                </dt>
                <dd>{{ 'organizations.plan.' + org.subscriptionPlan | transloco }}</dd>
              </div>
              <div class="flex flex-col gap-1">
                <dt class="text-ink-600">{{ 'organizations.fields.createdAt' | transloco }}</dt>
                <dd>{{ date(org.createdAt) }}</dd>
              </div>
            </dl>
          </clg-section-card>

          <clg-section-card class="text-sm" titleKey="organizations.summary.orgAdmin">
            <dl class="flex flex-col gap-1" data-testid="invite-status">
              <dt class="text-ink-600">{{ 'organizations.fields.inviteStatus' | transloco }}</dt>
              <dd>
                <clg-badge [tone]="inviteTone(org.orgAdminLoginStatus)">
                  {{ 'organizations.invite.' + (org.orgAdminLoginStatus ?? 'NONE') | transloco }}
                </clg-badge>
              </dd>
            </dl>
            <div class="flex flex-col items-start gap-2 border-t border-ink-200 pt-4">
              <button
                type="button"
                clgButton
                data-testid="resend-invite"
                [attr.aria-describedby]="org.orgAdminLoginStatus ? null : 'no-invite-hint'"
                [disabled]="resending() || !org.orgAdminLoginStatus"
                (click)="resend(org.id)"
              >
                {{ 'organizations.summary.resendInvite' | transloco }}
              </button>
              @if (!org.orgAdminLoginStatus) {
                <p id="no-invite-hint" class="text-ink-600" data-testid="no-invite-hint">
                  {{ 'organizations.summary.noInvite' | transloco }}
                </p>
              }
            </div>
          </clg-section-card>
        </div>

        <div class="flex flex-col gap-4">
          <div
            class="flex gap-1 border-b border-ink-200"
            role="tablist"
            [attr.aria-label]="'organizations.tabs.label' | transloco"
          >
            @for (t of tabs; track t) {
              <button
                type="button"
                role="tab"
                class="-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700"
                [class.border-forest-700]="tab() === t"
                [class.text-forest-800]="tab() === t"
                [class.border-transparent]="tab() !== t"
                [class.text-ink-600]="tab() !== t"
                [id]="'org-tab-' + t"
                [attr.data-testid]="'tab-' + t"
                [attr.aria-selected]="tab() === t"
                [attr.aria-controls]="'org-panel-' + t"
                [attr.tabindex]="tab() === t ? 0 : -1"
                (click)="select(t)"
                (keydown)="onTabKey($event)"
              >
                {{ 'organizations.tabs.' + t | transloco }}
              </button>
            }
          </div>
          <div
            role="tabpanel"
            [id]="'org-panel-' + tab()"
            [attr.aria-labelledby]="'org-tab-' + tab()"
            [attr.data-testid]="'panel-' + tab()"
          >
            @if (tab() === 'specialties') {
              <app-org-specialties-tab [orgId]="org.id" />
            } @else {
              <app-org-centers-tab [orgId]="org.id" />
            }
          </div>
        </div>
      } @else if (organization.error()) {
        <clg-empty-state [titleKey]="errorKey()" data-testid="load-error">
          @if (!notFound()) {
            <button type="button" clgButton class="mt-2" (click)="organization.reload()">
              {{ 'organizations.summary.retry' | transloco }}
            </button>
          }
        </clg-empty-state>
      } @else if (organization.isLoading()) {
        <div
          class="grid items-start gap-6 xl:grid-cols-3"
          data-testid="summary-skeleton"
          aria-hidden="true"
        >
          <div
            class="flex h-56 flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-6 shadow-sm xl:col-span-2"
          >
            <div
              class="h-4 w-1/3 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
            ></div>
            <div
              class="h-4 w-2/3 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
            ></div>
            <div
              class="h-4 w-1/2 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
            ></div>
          </div>
          <div
            class="flex h-40 flex-col gap-4 rounded-lg border border-ink-200 bg-surface p-6 shadow-sm"
          >
            <div
              class="h-4 w-1/2 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
            ></div>
            <div class="h-8 w-32 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"></div>
          </div>
        </div>
      }
    </section>
  `,
})
export class OrganizationSummaryPage {
  private readonly api = inject(OrganizationsApi);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);

  private readonly orgId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('orgId') ?? '')),
    { initialValue: '' },
  );
  private readonly governorates = toSignal(this.api.governorates(), { initialValue: [] });
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly queryTab = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('tab'))),
    { initialValue: null },
  );
  /** Chosen on this page, else from the URL, else Specialties. */
  private readonly chosenTab = signal<SummaryTab | null>(null);
  protected readonly tabs = TABS;
  protected readonly tab = computed<SummaryTab>(() => {
    const query = this.queryTab();
    return this.chosenTab() ?? TABS.find((t) => t === query) ?? 'specialties';
  });

  protected readonly ar = computed(() => this.language.language() === 'ar');
  protected readonly resending = signal(false);
  protected readonly statusTone = statusTone;
  protected readonly inviteTone = inviteTone;
  protected readonly organization = rxResource({
    params: () => this.orgId() || undefined,
    stream: ({ params }) => this.api.get(params),
  });

  /** Status of the failed load: 0 offline, 404 unknown organization, anything else the server. */
  private readonly errorStatus = computed(() => {
    // The resource wraps errors that are not an Error (HttpErrorResponse) and keeps them as cause.
    const error = this.organization.error();
    const http = error instanceof HttpErrorResponse ? error : error?.cause;
    return http instanceof HttpErrorResponse ? http.status : undefined;
  });
  protected readonly notFound = computed(() => this.errorStatus() === 404);
  protected readonly errorKey = computed(() => {
    if (this.notFound()) return 'errors.organization.not-found';
    return this.errorStatus() === 0 ? NETWORK_ERROR_KEY : SERVER_ERROR_KEY;
  });

  protected select(tab: SummaryTab): void {
    this.chosenTab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Arrow keys, Home and End move between the tabs (in reading order, so mirrored in RTL). */
  protected onTabKey(event: KeyboardEvent): void {
    const index = TABS.indexOf(this.tab());
    const rtl = this.ar();
    const step: Record<string, number> = {
      ArrowRight: rtl ? -1 : 1,
      ArrowLeft: rtl ? 1 : -1,
    };
    let next: number;
    if (event.key in step) {
      next = (index + step[event.key] + TABS.length) % TABS.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = TABS.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    this.select(TABS[next]);
    const button = (event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(
      `#org-tab-${TABS[next]}`,
    );
    button?.focus();
  }

  protected governorate(code: string): string {
    const item = this.governorates().find((g) => g.code === code);
    return item ? (this.ar() ? item.nameAr : item.nameEn) : code;
  }

  protected date(iso: string): string {
    return formatDate(iso, this.language.language());
  }

  protected resend(orgId: string): void {
    this.resending.set(true);
    this.api
      .resendInvite(orgId)
      .pipe(finalize(() => this.resending.set(false)))
      .subscribe(() => {
        this.toasts.show({ kind: 'success', messageKey: 'organizations.summary.resent' });
        this.organization.reload();
      });
  }
}
