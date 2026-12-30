import { DIALOG_DATA, DialogConfig, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  ClgAlert,
  ClgBilingualField,
  ClgButton,
  ClgCheckChip,
  ClgConfirmService,
  ClgDialog,
  ClgProgressBar,
  FormErrorsService,
  ToastService,
  WriteErrors,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { SchedulerApi } from '../data/scheduler-api';
import { AppointmentType } from '../data/scheduler.models';
import { SLOT_COUNTS, cleanName, typeNameValidator } from './appointment-types';
import { confirmLeave } from './confirm-leave';

export interface AppointmentTypeDialogData {
  /** The type to edit; null adds a new one. */
  type: AppointmentType | null;
  /** Every type of the organization, for the unique names. */
  types: readonly AppointmentType[];
  /** Called when the types on the server may have changed. */
  saved: () => void;
}

type Problem = 'stale' | 'rejected';

/** Adds or edits one appointment type: both names and the length in slots. */
@Component({
  selector: 'clg-appointment-type-dialog',
  imports: [
    ClgAlert,
    ClgBilingualField,
    ClgButton,
    ClgCheckChip,
    ClgDialog,
    ClgProgressBar,
    ReactiveFormsModule,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog
      [titleKey]="
        type
          ? 'scheduler.configuration.appointmentTypes.editTitle'
          : 'scheduler.configuration.appointmentTypes.addTitle'
      "
    >
      <form
        id="appointment-type-form"
        class="flex flex-col gap-4"
        novalidate
        autocomplete="off"
        (submit)="$event.preventDefault(); save()"
      >
        <clg-bilingual-field
          labelKey="scheduler.configuration.appointmentTypes.name"
          arField="nameAr"
          enField="nameEn"
          [ar]="nameAr"
          [en]="nameEn"
        />
        <div
          class="flex flex-col gap-2"
          role="radiogroup"
          data-testid="type-slots"
          aria-labelledby="appointment-type-slots-label"
          aria-describedby="appointment-type-slots-help"
        >
          <span class="text-sm font-medium text-ink-700" id="appointment-type-slots-label">
            {{ 'scheduler.configuration.appointmentTypes.slots' | transloco }}
          </span>
          <div class="flex">
            @for (count of slotCounts; track count) {
              <label clgCheckChip joined class="min-w-12">
                <input
                  type="radio"
                  name="appointment-type-slots"
                  [value]="count"
                  [checked]="slots() === count"
                  (change)="slots.set(count)"
                />
                <span>{{ count }}</span>
              </label>
            }
          </div>
          <p class="text-sm text-ink-600" id="appointment-type-slots-help" data-testid="slots-help">
            {{ 'scheduler.configuration.appointmentTypes.slotsHelp' | transloco }}
          </p>
        </div>
        @switch (problem()) {
          @case ('stale') {
            <div class="flex flex-wrap items-center gap-3">
              <clg-alert class="min-w-0 flex-1 basis-72" data-testid="type-stale">
                {{ 'scheduler.configuration.stale.message' | transloco }}
              </clg-alert>
              <button
                clgButton
                type="button"
                data-testid="type-reload"
                [attr.aria-disabled]="saving() ? true : null"
                (click)="reload()"
              >
                {{ 'scheduler.configuration.stale.reload' | transloco }}
              </button>
            </div>
          }
          @case ('rejected') {
            <clg-alert data-testid="type-rejected">
              {{ 'scheduler.configuration.appointmentTypes.rejected' | transloco }}
            </clg-alert>
          }
        }
        @if (saving()) {
          <clg-progress-bar />
        }
      </form>
      <ng-container clgDialogActions>
        <button
          clgButton
          type="button"
          data-testid="type-cancel"
          [attr.aria-disabled]="saving() ? true : null"
          (click)="ref.close()"
        >
          {{ 'common.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          type="submit"
          form="appointment-type-form"
          variant="primary"
          data-testid="type-save"
          [attr.aria-disabled]="saving() ? true : null"
        >
          {{ 'common.actions.save' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class AppointmentTypeDialog {
  /** Every way of closing (Escape, backdrop, ×, Cancel) first asks about unsaved changes. */
  static readonly config: DialogConfig<
    AppointmentTypeDialogData,
    DialogRef<void, AppointmentTypeDialog>
  > = {
    closePredicate: (_result, _config, dialog) =>
      !(dialog instanceof AppointmentTypeDialog) || dialog.mayClose(),
  };

  private readonly api = inject(SchedulerApi);
  private readonly toasts = inject(ToastService);
  private readonly writeErrors = inject(WriteErrors);
  private readonly formErrors = inject(FormErrorsService);
  private readonly confirm = inject(ClgConfirmService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly data = inject<AppointmentTypeDialogData>(DIALOG_DATA);

  protected readonly slotCounts = SLOT_COUNTS;
  /** The saved type as last read; null for a new one. */
  protected type = this.data.type;
  private others = this.othersOf(this.data.types);

  protected readonly nameAr = new FormControl(this.type?.nameAr ?? '', {
    nonNullable: true,
    validators: typeNameValidator(() => this.others.map((other) => other.nameAr)),
  });
  protected readonly nameEn = new FormControl(this.type?.nameEn ?? '', {
    nonNullable: true,
    validators: typeNameValidator(() => this.others.map((other) => other.nameEn)),
  });
  protected readonly slots = signal(this.type?.slots ?? 1);

  protected readonly saving = signal(false);
  protected readonly problem = signal<Problem | null>(null);
  /** Closing was confirmed, or there is nothing left to lose. */
  private leaving = false;
  private asking = false;

  constructor() {
    this.formErrors.clear();
    this.destroyRef.onDestroy(() => this.formErrors.clear());
  }

  /** False while saving, and while the user is asked about unsaved changes. */
  mayClose(): boolean {
    if (this.saving()) {
      return false;
    }
    if (this.leaving || !this.changed()) {
      return true;
    }
    if (!this.asking) {
      this.asking = true;
      confirmLeave(this.confirm, true)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((leave) => {
          this.asking = false;
          if (leave) {
            this.close();
          }
        });
    }
    return false;
  }

  protected save(): void {
    if (this.saving()) {
      return;
    }
    this.problem.set(null);
    this.formErrors.clear();
    this.nameAr.markAsTouched();
    this.nameEn.markAsTouched();
    this.nameAr.updateValueAndValidity();
    this.nameEn.updateValueAndValidity();
    if (this.nameAr.invalid || this.nameEn.invalid) {
      this.focusFirstError();
      return;
    }
    const values = {
      nameAr: cleanName(this.nameAr.value),
      nameEn: cleanName(this.nameEn.value),
      slots: this.slots(),
    };
    const type = this.type;
    this.saving.set(true);
    (type
      ? this.api.saveAppointmentType({ ...type, ...values })
      : this.api.addAppointmentType({ ...values, active: true })
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.toasts.success(
            type
              ? 'scheduler.configuration.appointmentTypes.saved'
              : 'scheduler.configuration.appointmentTypes.added',
          );
          this.data.saved();
          this.close();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          if (error instanceof HttpErrorResponse && error.status === 412) {
            this.problem.set('stale');
            this.focus('[data-testid="type-reload"]');
          } else if (this.writeErrors.handle(error).onField) {
            this.problem.set('rejected');
            this.focusFirstError();
          }
        },
      });
  }

  /** After a 412: shows the type as it is now; what was entered is dropped. */
  protected reload(): void {
    const id = this.type?.id;
    if (this.saving() || !id) {
      return;
    }
    this.saving.set(true);
    this.api
      .appointmentTypes()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (types) => {
          this.saving.set(false);
          this.data.saved();
          const current = types.find((item) => item.id === id);
          if (!current) {
            this.close();
            return;
          }
          this.type = current;
          this.others = this.othersOf(types);
          this.nameAr.reset(current.nameAr);
          this.nameEn.reset(current.nameEn);
          this.slots.set(current.slots);
          this.problem.set(null);
          this.focus('input');
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.writeErrors.handle(error);
        },
      });
  }

  private close(): void {
    this.leaving = true;
    this.ref.close();
  }

  private changed(): boolean {
    return (
      this.nameAr.value !== (this.type?.nameAr ?? '') ||
      this.nameEn.value !== (this.type?.nameEn ?? '') ||
      this.slots() !== (this.type?.slots ?? 1)
    );
  }

  private othersOf(types: readonly AppointmentType[]): readonly AppointmentType[] {
    return types.filter((other) => other.id !== this.type?.id);
  }

  private focusFirstError(): void {
    this.focus('input[aria-invalid="true"]');
  }

  /** Focuses the element once the current change is on the page. */
  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
