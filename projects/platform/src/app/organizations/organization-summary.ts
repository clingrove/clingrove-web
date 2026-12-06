import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import { ClgBadge, ClgButton, ClgPageHeader, ClgProgressBar, ToastService } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { finalize, map } from 'rxjs';

import { formatDate } from './format';
import { OrganizationsApi } from './organizations-api';
import { inviteTone, statusTone } from './tones';

/** Organization summary (LLD-TA-01 §14.1): registry fields, Org Admin invite, resend. */
@Component({
  selector: 'app-organization-summary',
  imports: [RouterLink, TranslocoPipe, ClgBadge, ClgButton, ClgPageHeader, ClgProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-4xl flex-col gap-6">
      <a
        routerLink="/organizations"
        class="self-start text-sm font-medium text-forest-700 hover:underline"
      >
        {{ 'organizations.summary.back' | transloco }}
      </a>
      @if (organization.isLoading()) {
        <clg-progress-bar />
      }
      @if (organization.hasValue()) {
        @let org = organization.value();
        <clg-page-header
          eyebrowKey="organizations.list.title"
          titleKey="organizations.summary.title"
        >
          <p class="text-lg text-ink-700" data-testid="org-name">
            {{ ar() ? org.legalNameAr : org.legalNameEn }}
          </p>
        </clg-page-header>
        <dl
          class="grid gap-x-6 gap-y-3 rounded-lg border border-ink-200 bg-surface p-4 text-sm shadow-sm sm:grid-cols-[max-content_1fr] md:p-6"
        >
          <dt class="text-ink-600">{{ 'organizations.fields.legalName' | transloco }}</dt>
          <dd>
            {{ org.legalNameAr }} · <span lang="en">{{ org.legalNameEn }}</span>
          </dd>
          <dt class="text-ink-600">
            {{ 'organizations.fields.commercialRegistrationNo' | transloco }}
          </dt>
          <dd dir="ltr" class="text-start">{{ org.commercialRegistrationNo }}</dd>
          <dt class="text-ink-600">{{ 'organizations.fields.governorate' | transloco }}</dt>
          <dd>{{ governorate(org.governorateCode) }}</dd>
          <dt class="text-ink-600">{{ 'organizations.fields.subscriptionPlan' | transloco }}</dt>
          <dd>{{ 'organizations.plan.' + org.subscriptionPlan | transloco }}</dd>
          <dt class="text-ink-600">{{ 'organizations.fields.status' | transloco }}</dt>
          <dd>
            <clg-badge [tone]="statusTone(org.status)">
              {{ 'organizations.status.' + org.status | transloco }}
            </clg-badge>
          </dd>
          <dt class="text-ink-600">{{ 'organizations.fields.createdAt' | transloco }}</dt>
          <dd>{{ date(org.createdAt) }}</dd>
        </dl>

        <section
          class="flex flex-col gap-3 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
        >
          <h3 class="text-lg leading-snug">
            {{ 'organizations.summary.orgAdmin' | transloco }}
          </h3>
          <p class="flex items-center gap-2 text-sm text-ink-700" data-testid="invite-status">
            {{ 'organizations.fields.inviteStatus' | transloco }}:
            <clg-badge [tone]="inviteTone(org.orgAdminLoginStatus)">
              {{ 'organizations.invite.' + (org.orgAdminLoginStatus ?? 'NONE') | transloco }}
            </clg-badge>
          </p>
          <div>
            <button
              type="button"
              clgButton
              data-testid="resend-invite"
              [disabled]="resending() || !org.orgAdminLoginStatus"
              (click)="resend(org.id)"
            >
              {{ 'organizations.summary.resendInvite' | transloco }}
            </button>
          </div>
        </section>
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

  protected readonly ar = computed(() => this.language.language() === 'ar');
  protected readonly resending = signal(false);
  protected readonly statusTone = statusTone;
  protected readonly inviteTone = inviteTone;
  protected readonly organization = rxResource({
    params: () => this.orgId() || undefined,
    stream: ({ params }) => this.api.get(params),
  });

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
