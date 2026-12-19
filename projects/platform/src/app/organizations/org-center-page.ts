import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ClgButton, ClgCenterForm, ClgPageHeader, ToastService } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { OrgSetupApi } from './org-setup-api';
import { OrganizationsApi } from './organizations-api';

/**
 * Super User: create (`/organizations/:orgId/centers/new`) or edit
 * (`/organizations/:orgId/centers/:centerId`) a center of an organization (LLD-TA-01 §5.3).
 * The form is the one the Org Admin uses (@clingrove/ui); back goes to the Centers tab.
 */
@Component({
  selector: 'app-org-center-page',
  imports: [RouterLink, TranslocoPipe, ClgButton, ClgCenterForm, ClgPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header
        eyebrowKey="organizations.summary.title"
        [titleKey]="centerId() ? 'organizations.centers.editTitle' : 'organizations.centers.new'"
      >
        <a
          clgButton
          clgPageHeaderActions
          variant="secondary"
          data-testid="back"
          [routerLink]="back()"
          [queryParams]="tabQuery"
        >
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
          {{ 'organizations.centers.back' | transloco }}
        </a>
      </clg-page-header>
      <clg-center-form
        [centerId]="centerId()"
        [centers]="centers()"
        [specialties]="specialties()"
        [reference]="reference"
        [cancelLink]="back()"
        [cancelQuery]="tabQuery"
        (saved)="saved()"
      />
    </section>
  `,
})
export class OrgCenterPage {
  private readonly setup = inject(OrgSetupApi);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly reference = inject(OrganizationsApi);

  /** Route parameters (withComponentInputBinding); centerId is missing when creating. */
  readonly orgId = input.required<string>();
  readonly centerId = input<string>();

  protected readonly centers = computed(() => this.setup.centers(this.orgId()));
  protected readonly specialties = computed(() => this.setup.specialties(this.orgId()));
  protected readonly back = computed(() => ['/organizations', this.orgId()]);
  protected readonly tabQuery = { tab: 'centers' };

  protected saved(): void {
    this.toasts.show({ kind: 'success', messageKey: 'organizations.saved' });
    void this.router.navigate(this.back(), { queryParams: this.tabQuery });
  }
}
