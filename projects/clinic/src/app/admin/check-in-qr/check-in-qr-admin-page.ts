import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgDialog,
  ClgDialogService,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AdminCentersApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import { Center } from '../admin.models';
import { localName } from '../format';
import { PatientSettingsApi } from '../settings/patient-settings-api';

interface RotateData {
  name: string;
}

/** Confirms a rotation: printed codes of the center stop working. Closes with true to go ahead. */
@Component({
  selector: 'app-rotate-qr-dialog',
  imports: [TranslocoPipe, ClgButton, ClgDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="admin.checkInQr.rotateDialog.title">
      <div class="flex flex-col gap-2">
        <p class="text-xs font-semibold tracking-wider text-forest-700 uppercase" dir="auto">
          {{ data.name }}
        </p>
        <p>{{ 'admin.checkInQr.rotateDialog.body' | transloco }}</p>
      </div>
      <ng-container clgDialogActions>
        <button clgButton type="button" (click)="ref.close(false)">
          {{ 'admin.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          variant="danger"
          type="button"
          data-testid="confirm-rotate"
          (click)="ref.close(true)"
        >
          {{ 'admin.checkInQr.rotate' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class RotateQrDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly data = inject<RotateData>(DIALOG_DATA);
}

/**
 * Org Admin: rotate a center's check-in QR (LLD-PAT-03 §6; LLD-PAT-02 §4.1). The new version
 * makes every printed code of that center stop working; the desk prints the new one.
 */
@Component({
  selector: 'app-check-in-qr-admin-page',
  imports: [
    TranslocoPipe,
    ClgAlert,
    ClgBadge,
    ClgButton,
    ClgEmptyState,
    ClgPageHeader,
    ClgProgressBar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="admin.eyebrow" titleKey="admin.checkInQr.title" />

      <div class="flex flex-col gap-4">
        <p class="max-w-3xl text-sm text-ink-600">{{ 'admin.checkInQr.hint' | transloco }}</p>

        @if (loading() && centers().length === 0) {
          <ul
            class="flex flex-col divide-y divide-ink-200 rounded-lg border border-ink-200 bg-surface shadow-sm"
            aria-hidden="true"
            data-testid="list-skeleton"
          >
            @for (row of skeletonRows; track row) {
              <li class="flex items-center gap-4 px-4 py-4">
                <div
                  class="h-3 w-40 flex-1 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
                ></div>
                <div
                  class="h-9 w-28 animate-pulse rounded-md bg-ink-100 motion-reduce:animate-none"
                ></div>
              </li>
            }
          </ul>
        } @else {
          @if (loading()) {
            <clg-progress-bar />
          }
          @if (centers().length === 0) {
            <clg-empty-state titleKey="admin.checkInQr.empty" />
          } @else {
            <ul
              class="flex flex-col divide-y divide-ink-200 rounded-lg border border-ink-200 bg-surface shadow-sm"
            >
              @for (c of centers(); track c.id) {
                <li class="flex flex-col gap-2 px-4 py-3" data-testid="qr-center-row">
                  <div class="flex flex-wrap items-center gap-3">
                    <span
                      class="flex-1 font-medium"
                      [class.text-ink-900]="c.active"
                      [class.text-ink-600]="!c.active"
                      [id]="'qr-center-' + c.id"
                    >
                      {{ name(c) }}
                    </span>
                    <clg-badge [tone]="c.active ? 'success' : 'neutral'">
                      {{ (c.active ? 'admin.status.active' : 'admin.status.inactive') | transloco }}
                    </clg-badge>
                    <!-- Described by the center's name: "Rotate QR, C0 Main". -->
                    <button
                      clgButton
                      type="button"
                      data-testid="rotate"
                      [attr.aria-describedby]="'qr-center-' + c.id"
                      [disabled]="busy() === c.id"
                      (click)="rotate(c)"
                    >
                      {{ 'admin.checkInQr.rotate' | transloco }}
                    </button>
                  </div>
                  @if (rotated()[c.id]; as version) {
                    <clg-alert tone="success" data-testid="rotated">
                      {{ 'admin.checkInQr.rotated' | transloco: { version } }}
                    </clg-alert>
                  }
                  @if (rowErrors()[c.id]; as message) {
                    <clg-alert data-testid="row-error">{{ message }}</clg-alert>
                  }
                </li>
              }
            </ul>
          }
        }
      </div>
    </section>
  `,
})
export class CheckInQrAdminPage {
  private readonly centersApi = inject(AdminCentersApi);
  private readonly api = inject(PatientSettingsApi);
  private readonly errors = inject(AdminErrors);
  private readonly dialogs = inject(ClgDialogService);
  private readonly language = inject(LanguageService);

  protected readonly skeletonRows = [1, 2, 3];
  protected readonly loading = signal(true);
  protected readonly centers = signal<Center[]>([]);
  protected readonly busy = signal<string | null>(null);
  /** New QR version per rotated center. */
  protected readonly rotated = signal<Readonly<Record<string, number>>>({});
  protected readonly rowErrors = signal<Readonly<Record<string, string>>>({});
  private readonly lang = computed(() => this.language.language());

  constructor() {
    this.centersApi.list(0, 100).subscribe({
      next: (page) => {
        this.centers.set(page.content);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected name(center: Center): string {
    return localName(center, this.lang());
  }

  protected rotate(center: Center): void {
    const data: RotateData = { name: this.name(center) };
    this.dialogs
      .open<boolean>(RotateQrDialog, { data })
      .closed.subscribe((ok) => ok && this.doRotate(center));
  }

  private doRotate(center: Center): void {
    this.busy.set(center.id);
    this.rowErrors.update((all) => {
      const next = { ...all };
      delete next[center.id];
      return next;
    });
    this.api.rotateIntakeToken(center.id).subscribe({
      next: (qr) => {
        this.busy.set(null);
        this.rotated.update((all) => ({ ...all, [center.id]: qr.tokenVersion }));
      },
      error: (error: unknown) => {
        this.busy.set(null);
        const result = this.errors.handle(error, { inline: true });
        if (result.message) {
          this.rowErrors.update((all) => ({ ...all, [center.id]: result.message as string }));
        }
      },
    });
  }
}
