import { Dir } from '@angular/cdk/bidi';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgConfirmService, ToastService, WriteErrors, localName } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, switchMap, tap } from 'rxjs';

import { dateLabel } from '../configuration/closed-dates';
import { SchedulerApi } from '../data/scheduler-api';
import { Absence } from '../data/scheduler.models';
import { ScheduleStore } from './schedule.store';

/** Under the button, aligned to its end edge (right in English, left in Arabic), else above. */
const BELOW_END: ConnectedPosition[] = [
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
];

/** The menu of a doctor's column in the day view: marks the doctor absent that day, or undoes it. */
@Component({
  selector: 'clg-absence-menu',
  imports: [CdkMenu, CdkMenuItem, CdkMenuTrigger, Dir, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Dir: the menu opens in the current direction, also after a language switch. -->
    <div [dir]="language.direction()">
      <button
        #trigger
        type="button"
        class="group flex size-10 cursor-pointer items-start justify-center pt-1 text-ink-600 outline-none hover:text-ink-900"
        data-testid="doctor-menu"
        [attr.aria-label]="'scheduler.schedule.absence.menu' | transloco: { doctor: doctor() }"
        [cdkMenuTriggerFor]="menu"
        [cdkMenuPosition]="position"
      >
        <!-- Smaller than the button, so it does not cover the hours below the name. -->
        <span
          class="flex size-7 items-center justify-center rounded-md group-hover:bg-ink-100 group-focus-visible:outline-2 group-focus-visible:-outline-offset-2 group-focus-visible:outline-forest-700 group-aria-expanded:bg-ink-100"
        >
          <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <circle cx="10" cy="4" r="1.6" />
            <circle cx="10" cy="10" r="1.6" />
            <circle cx="10" cy="16" r="1.6" />
          </svg>
        </span>
      </button>
    </div>

    <ng-template #menu>
      <div
        cdkMenu
        class="flex w-48 flex-col rounded-lg border border-ink-200 bg-surface p-1.5 shadow-lg"
      >
        <button
          type="button"
          cdkMenuItem
          class="flex min-h-10 w-full cursor-pointer items-center rounded-md px-3 py-2 text-start text-sm text-ink-800 outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          [attr.data-testid]="action() + '-absence'"
          [cdkMenuItemDisabled]="saving()"
          (cdkMenuItemTriggered)="ask()"
        >
          {{ 'scheduler.schedule.absence.' + action() + '.action' | transloco }}
        </button>
      </div>
    </ng-template>
  `,
})
export class AbsenceMenu {
  private readonly api = inject(SchedulerApi);
  private readonly store = inject(ScheduleStore);
  private readonly confirm = inject(ClgConfirmService);
  private readonly toasts = inject(ToastService);
  private readonly writeErrors = inject(WriteErrors);
  protected readonly language = inject(LanguageService);

  readonly doctorId = input.required<string>();
  /** The doctor's name. */
  readonly doctor = input.required<string>();
  readonly action = input.required<'mark' | 'remove'>();
  /** Appointments of the day that get the mark, or lose it. */
  readonly affected = input.required<number>();

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  protected readonly position = BELOW_END;
  protected readonly saving = signal(false);

  protected ask(): void {
    const action = this.action();
    const absence: Absence = {
      doctorId: this.doctorId(),
      centerId: this.store.centerId(),
      date: this.store.date(),
    };
    const language = this.language.language();
    const center = this.store.centers()?.find(({ id }) => id === absence.centerId);
    const key = `scheduler.schedule.absence.${action}`;
    const date = dateLabel(absence.date, language);
    // Not tied to this component: moving to another day does not cancel a save under way.
    this.confirm
      .ask({
        titleKey: `${key}.title`,
        messageKey: `${key}.message`,
        confirmKey: `${key}.action`,
        params: {
          doctor: this.doctor(),
          date,
          center: center ? localName(center, language) : '',
          count: this.affected(),
        },
        emphasis: date,
        danger: action === 'mark',
      })
      .pipe(
        // The dialog would give the focus back to the pressed menu item, which is gone.
        tap(() => this.trigger().nativeElement.focus()),
        filter((confirmed) => confirmed),
        tap(() => this.saving.set(true)),
        switchMap(() =>
          action === 'mark' ? this.api.addAbsence(absence) : this.api.removeAbsence(absence),
        ),
      )
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.toasts.success(`${key}.done`);
          this.store.retry();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          // Field errors have no field here, e.g. the date is past since midnight.
          if (this.writeErrors.handle(error).onField) {
            this.toasts.error({ messageKey: 'scheduler.schedule.absence.rejected' });
          }
          // Someone else already removed it: show the day as it is now.
          if (error instanceof HttpErrorResponse && error.status === 404) {
            this.store.retry();
          }
        },
      });
  }
}
