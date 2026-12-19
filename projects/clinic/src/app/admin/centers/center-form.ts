import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ClgButton, ClgCenterForm, ClgPageHeader, ToastService } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AdminCentersApi, AdminReferenceApi } from '../admin-api';

/**
 * Edit a center (`/admin/centers/:id`, §5.3, §14.2, UC-6). The Org Admin no longer creates
 * centers or chooses their specialties: they are shown as chips and the PUT sends them back
 * unchanged, as tenant-admin still requires specialtyIds (CLG-232).
 */
@Component({
  selector: 'app-center-form',
  imports: [RouterLink, TranslocoPipe, ClgButton, ClgCenterForm, ClgPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.centers.title" titleKey="admin.centers.edit">
        <a clgButton clgPageHeaderActions variant="secondary" routerLink="/admin/centers">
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
          {{ 'admin.centers.title' | transloco }}
        </a>
      </clg-page-header>
      <clg-center-form
        cancelLink="/admin/centers"
        [centerId]="id()"
        [centers]="centers"
        [reference]="reference"
        [readOnlySpecialties]="true"
        (saved)="saved()"
      />
    </section>
  `,
})
export class CenterForm {
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly centers = inject(AdminCentersApi);
  protected readonly reference = inject(AdminReferenceApi);

  /** Route parameter. */
  readonly id = input.required<string>();

  protected saved(): void {
    this.toasts.show({ kind: 'success', messageKey: 'admin.saved' });
    void this.router.navigate(['/admin/centers']);
  }
}
