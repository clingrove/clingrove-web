import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgDialogService,
  ClgProgressBar,
  ClgSectionCard,
  ClgTable,
  ClgTableColumn,
  ToastService,
  WriteErrors,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subscription } from 'rxjs';

import { SchedulerApi } from '../data/scheduler-api';
import { AppointmentType } from '../data/scheduler.models';
import { AppointmentTypeDialog, AppointmentTypeDialogData } from './appointment-type-dialog';
import { isLastActive } from './appointment-types';

interface Row {
  id: string;
  name: string;
  slots: number;
  active: boolean;
  /** The actions column. */
  type: AppointmentType;
}

/**
 * "Appointment types": the kinds of visit of the whole organization, the same in every center.
 * A type is never deleted, only deactivated, and appointments keep the type they were booked with.
 */
@Component({
  selector: 'clg-appointment-types-card',
  imports: [ClgAlert, ClgBadge, ClgButton, ClgProgressBar, ClgSectionCard, ClgTable, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <clg-section-card titleKey="scheduler.configuration.appointmentTypes.title">
      <button
        clgButton
        clgSectionCardActions
        type="button"
        data-testid="add-type"
        [disabled]="!types()"
        (click)="edit(null)"
      >
        {{ 'scheduler.configuration.appointmentTypes.add' | transloco }}
      </button>
      <p class="text-sm text-ink-600" data-testid="types-hint">
        {{ 'scheduler.configuration.appointmentTypes.hint' | transloco }}
      </p>
      @if (stale()) {
        <div class="flex flex-wrap items-center gap-3">
          <clg-alert class="min-w-0 flex-1 basis-72" data-testid="types-stale">
            {{ 'scheduler.configuration.stale.message' | transloco }}
          </clg-alert>
          <button clgButton type="button" data-testid="types-reload" (click)="load()">
            {{ 'scheduler.configuration.stale.reload' | transloco }}
          </button>
        </div>
      }
      @if (loadFailed()) {
        <clg-alert data-testid="types-error">
          {{ 'scheduler.configuration.loadFailed' | transloco }}
        </clg-alert>
        <div>
          <button clgButton type="button" data-testid="retry-types" (click)="load()">
            {{ 'scheduler.configuration.retry' | transloco }}
          </button>
        </div>
      } @else if (!types()) {
        <clg-progress-bar />
      } @else {
        <clg-table
          emptyKey="scheduler.configuration.appointmentTypes.empty"
          [columns]="columns"
          [rows]="rows()"
          [trackBy]="trackRow"
        >
          <ng-template #cell let-row let-column="column">
            @switch (column.key) {
              @case ('name') {
                <span class="font-medium text-ink-900" data-testid="type-name">{{ row.name }}</span>
              }
              @case ('slots') {
                <span data-testid="type-slot-count">
                  {{
                    'scheduler.configuration.appointmentTypes.slotsCount.' + row.slots | transloco
                  }}
                </span>
              }
              @case ('active') {
                <clg-badge data-testid="type-status" [tone]="row.active ? 'success' : 'neutral'">
                  {{ (row.active ? 'common.status.active' : 'common.status.inactive') | transloco }}
                </clg-badge>
              }
              @default {
                <div
                  class="flex flex-col items-end gap-1"
                  data-testid="type-row"
                  [attr.data-id]="row.id"
                >
                  <div class="flex flex-wrap justify-end gap-2">
                    <button
                      clgButton
                      type="button"
                      variant="ghost"
                      data-testid="edit-type"
                      [attr.aria-label]="
                        'scheduler.configuration.appointmentTypes.editType'
                          | transloco: { name: row.name }
                      "
                      (click)="edit(row.type)"
                    >
                      {{ 'common.actions.edit' | transloco }}
                    </button>
                    <button
                      clgButton
                      type="button"
                      data-testid="toggle-type"
                      [variant]="row.active ? 'danger-ghost' : 'ghost'"
                      [attr.aria-label]="
                        'scheduler.configuration.appointmentTypes.' +
                          (row.active ? 'deactivateType' : 'reactivateType')
                          | transloco: { name: row.name }
                      "
                      [attr.aria-describedby]="refused() === row.id ? errorId(row.id) : null"
                      [attr.aria-disabled]="saving() ? true : null"
                      (click)="toggle(row.type)"
                    >
                      {{
                        'scheduler.configuration.appointmentTypes.' +
                          (row.active ? 'deactivate' : 'reactivate') | transloco
                      }}
                    </button>
                  </div>
                  @if (refused() === row.id) {
                    <p
                      class="text-sm whitespace-normal text-danger-700"
                      role="alert"
                      data-testid="last-active"
                      [id]="errorId(row.id)"
                    >
                      {{ 'scheduler.configuration.appointmentTypes.lastActive' | transloco }}
                    </p>
                  }
                </div>
              }
            }
          </ng-template>
        </clg-table>
      }
    </clg-section-card>
  `,
})
export class AppointmentTypesCard {
  private readonly api = inject(SchedulerApi);
  private readonly language = inject(LanguageService);
  private readonly dialogs = inject(ClgDialogService);
  private readonly toasts = inject(ToastService);
  private readonly writeErrors = inject(WriteErrors);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  protected readonly columns: readonly ClgTableColumn<Row>[] = [
    { key: 'name', headerKey: 'scheduler.configuration.appointmentTypes.name' },
    { key: 'slots', headerKey: 'scheduler.configuration.appointmentTypes.length', nowrap: true },
    { key: 'active', headerKey: 'scheduler.configuration.appointmentTypes.status', nowrap: true },
    {
      key: 'type',
      headerKey: 'scheduler.configuration.appointmentTypes.actions',
      align: 'end',
      hiddenHeader: true,
    },
  ];

  /** Every type of the organization; null until they are read. */
  protected readonly types = signal<readonly AppointmentType[] | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly saving = signal(false);
  /** Someone else changed the type that was being deactivated or reactivated. */
  protected readonly stale = signal(false);
  /** The ID of the type that could not be deactivated: it is the last active one. */
  protected readonly refused = signal<string | null>(null);
  protected readonly rows = computed<Row[]>(() => {
    const language = this.language.language();
    return (this.types() ?? []).map((type) => ({
      id: type.id,
      name: localName(type, language),
      slots: type.slots,
      active: type.active,
      type,
    }));
  });

  /** The running load; a new one replaces it. */
  private request?: Subscription;

  constructor() {
    this.load();
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  protected readonly trackRow = (row: Row) => row.id;

  protected errorId(id: string): string {
    return `clg-type-error-${id}`;
  }

  /** Reads the types again; the ones on the page stay until then. */
  protected load(): void {
    this.request?.unsubscribe();
    this.loadFailed.set(false);
    this.stale.set(false);
    this.refused.set(null);
    this.request = this.api.appointmentTypes().subscribe({
      next: (types) => this.types.set(types),
      error: () => {
        this.types.set(null);
        this.loadFailed.set(true);
      },
    });
  }

  protected edit(type: AppointmentType | null): void {
    this.refused.set(null);
    const data: AppointmentTypeDialogData = {
      type,
      types: this.types() ?? [],
      saved: () => this.load(),
    };
    this.dialogs.open(AppointmentTypeDialog, {
      ...AppointmentTypeDialog.config,
      data,
      // The app provides SchedulerApi on the route, which a dialog does not see by itself.
      injector: this.injector,
    });
  }

  /** Deactivates an active type, reactivates an inactive one. The button keeps the focus. */
  protected toggle(type: AppointmentType): void {
    if (this.saving()) {
      return;
    }
    this.stale.set(false);
    if (isLastActive(type, this.types() ?? [])) {
      this.refused.set(type.id);
      return;
    }
    this.refused.set(null);
    this.saving.set(true);
    this.api
      .saveAppointmentType({ ...type, active: !type.active })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.types.update(
            (types) => types?.map((item) => (item.id === saved.id ? saved : item)) ?? null,
          );
          this.toasts.success(
            saved.active
              ? 'scheduler.configuration.appointmentTypes.reactivated'
              : 'scheduler.configuration.appointmentTypes.deactivated',
          );
        },
        error: (error: unknown) => {
          this.saving.set(false);
          if (error instanceof HttpErrorResponse && error.status === 412) {
            this.stale.set(true);
          } else {
            this.writeErrors.handle(error);
          }
        },
      });
  }
}
