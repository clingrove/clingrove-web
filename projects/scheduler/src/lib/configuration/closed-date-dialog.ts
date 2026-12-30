import { DIALOG_DATA, DialogConfig, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgBadgeTone,
  ClgButton,
  ClgDialog,
  ClgInput,
  ClgProgressBar,
  FormErrorsService,
  ToastService,
  WriteErrors,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';

import { SchedulerApi } from '../data/scheduler-api';
import { SchedulerCenter } from '../data/scheduler-centers';
import { affectedCountOf } from '../data/scheduler-errors';
import { LocalDate } from '../data/scheduler.models';
import { CenterResult, TODAY, checkDate, dateLabel } from './closed-dates';

export interface ClosedDateDialogData {
  centerId: string;
  /** Every center of "Apply to all centers". */
  centers: readonly SchedulerCenter[];
  /** The dates the center is already closed on. */
  closed: readonly LocalDate[];
  /** Called after a save that may have changed the center. */
  saved: () => void;
}

type Problem = { kind: 'has-appointments'; count: number } | { kind: 'rejected' };

/** Adds a closed date to one center, or to all of them with a result per center. */
@Component({
  selector: 'clg-closed-date-dialog',
  imports: [
    ClgAlert,
    ClgBadge,
    ClgButton,
    ClgDialog,
    ClgInput,
    ClgProgressBar,
    ReactiveFormsModule,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog
      [titleKey]="
        results()
          ? 'scheduler.configuration.closedDates.results.title'
          : 'scheduler.configuration.closedDates.addTitle'
      "
    >
      <!-- Always on the page: a live region is only read when its text changes. -->
      <p class="sr-only" role="status" data-testid="result-status">
        @if (totals(); as counts) {
          {{ 'scheduler.configuration.closedDates.results.summary' | transloco: counts }}
        }
      </p>
      @if (results(); as list) {
        <p class="font-medium text-ink-900" data-testid="result-date">{{ savedLabel() }}</p>
        <ul class="mt-3 flex flex-col divide-y divide-ink-200 border-y border-ink-200">
          @for (result of list; track result.center.id) {
            <li
              class="flex flex-wrap items-center justify-between gap-2 py-3"
              data-testid="result"
              [attr.data-outcome]="result.outcome"
            >
              <span class="text-ink-900">{{ nameOf(result.center) }}</span>
              <clg-badge [tone]="tones[result.outcome]">
                {{
                  'scheduler.configuration.closedDates.results.' + result.outcome
                    | transloco: { count: result.count }
                }}
              </clg-badge>
            </li>
          }
        </ul>
      } @else {
        <form
          id="closed-date-form"
          class="flex flex-col gap-4"
          novalidate
          autocomplete="off"
          (submit)="$event.preventDefault(); save()"
        >
          @let problemKey = error();
          <clg-input
            type="date"
            field="date"
            labelKey="scheduler.configuration.closedDates.date"
            data-testid="closed-date"
            [formControl]="date"
            [error]="
              problemKey
                ? ('scheduler.configuration.closedDates.errors.' + problemKey | transloco)
                : null
            "
          />
          <label class="flex min-h-11 cursor-pointer items-center gap-3 md:min-h-10">
            <input
              type="checkbox"
              class="size-4 shrink-0 accent-forest-700"
              data-testid="all-centers"
              [formControl]="allCenters"
            />
            <span class="text-ink-900">
              {{ 'scheduler.configuration.closedDates.allCenters' | transloco }}
            </span>
          </label>
          @if (problem(); as refused) {
            @if (refused.kind === 'has-appointments') {
              <clg-alert data-testid="date-refused">
                {{
                  'scheduler.configuration.closedDates.hasAppointments'
                    | transloco: { count: refused.count }
                }}
              </clg-alert>
            } @else {
              <clg-alert data-testid="date-rejected">
                {{ 'scheduler.configuration.closedDates.errors.rejected' | transloco }}
              </clg-alert>
            }
          }
          @if (saving()) {
            <clg-progress-bar />
          }
        </form>
      }
      <ng-container clgDialogActions>
        @if (results()) {
          <button
            clgButton
            type="button"
            variant="primary"
            data-testid="results-close"
            (click)="ref.close()"
          >
            {{ 'common.actions.close' | transloco }}
          </button>
        } @else {
          <button
            clgButton
            type="button"
            data-testid="closed-date-cancel"
            [attr.aria-disabled]="saving() ? true : null"
            (click)="ref.close()"
          >
            {{ 'common.actions.cancel' | transloco }}
          </button>
          <button
            clgButton
            type="submit"
            form="closed-date-form"
            variant="primary"
            data-testid="closed-date-save"
            [attr.aria-disabled]="saving() ? true : null"
          >
            {{ 'scheduler.configuration.closedDates.add' | transloco }}
          </button>
        }
      </ng-container>
    </clg-dialog>
  `,
})
export class ClosedDateDialog {
  /** Stays open while saving, so the result is always seen. */
  static readonly config: DialogConfig<ClosedDateDialogData, DialogRef<void, ClosedDateDialog>> = {
    closePredicate: (_result, _config, dialog) =>
      !(dialog instanceof ClosedDateDialog && dialog.saving()),
  };

  private readonly api = inject(SchedulerApi);
  private readonly language = inject(LanguageService);
  private readonly toasts = inject(ToastService);
  private readonly writeErrors = inject(WriteErrors);
  private readonly formErrors = inject(FormErrorsService);
  private readonly today = inject(TODAY);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly data = inject<ClosedDateDialogData>(DIALOG_DATA);

  protected readonly tones: Readonly<Record<CenterResult['outcome'], ClgBadgeTone>> = {
    closed: 'success',
    already: 'neutral',
    refused: 'danger',
    failed: 'warning',
  };

  protected readonly date = new FormControl('', { nonNullable: true });
  protected readonly allCenters = new FormControl(false, { nonNullable: true });
  private readonly dateValue = toSignal(this.date.valueChanges, { initialValue: '' });
  private readonly allValue = toSignal(this.allCenters.valueChanges, { initialValue: false });

  protected readonly saving = signal(false);
  protected readonly problem = signal<Problem | null>(null);
  protected readonly results = signal<readonly CenterResult[] | null>(null);
  private readonly savedDate = signal<LocalDate | null>(null);

  /** The message shows from the first save on, then follows every change. */
  private readonly checked = signal(false);
  protected readonly error = computed(() => (this.checked() ? this.check() : null));

  protected readonly savedLabel = computed(() => {
    const date = this.savedDate();
    return date && dateLabel(date, this.language.language());
  });
  protected readonly totals = computed(() => {
    const results = this.results();
    const count = (outcome: CenterResult['outcome']) =>
      results?.filter((result) => result.outcome === outcome).length ?? 0;
    return (
      results && {
        closed: count('closed'),
        already: count('already'),
        refused: count('refused'),
        failed: count('failed'),
      }
    );
  });

  constructor() {
    this.formErrors.clear();
    this.destroyRef.onDestroy(() => this.formErrors.clear());
  }

  protected save(): void {
    if (this.saving()) {
      return;
    }
    this.problem.set(null);
    this.formErrors.clear();
    this.checked.set(true);
    if (this.check()) {
      this.focus('[data-testid="closed-date"] input');
      return;
    }
    this.saving.set(true);
    if (this.allCenters.value) {
      this.closeAll(this.date.value);
    } else {
      this.closeOne(this.date.value);
    }
  }

  protected nameOf(center: SchedulerCenter): string {
    return localName(center, this.language.language());
  }

  /** With all centers, a date this center already has is a result, not an error. */
  private check() {
    return checkDate(this.dateValue(), this.today(), this.allValue() ? [] : this.data.closed);
  }

  private closeOne(date: LocalDate): void {
    this.api
      .addClosedDate(this.data.centerId, date)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.toasts.success('scheduler.configuration.closedDates.added');
          this.data.saved();
          this.ref.close();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const count = affectedCountOf(error);
          if (count !== null) {
            this.problem.set({ kind: 'has-appointments', count });
          } else if (this.writeErrors.handle(error).onField) {
            this.problem.set({ kind: 'rejected' });
          }
        },
      });
  }

  private closeAll(date: LocalDate): void {
    forkJoin(this.data.centers.map((center) => this.closeIn(center, date)))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((results) => {
        this.saving.set(false);
        this.savedDate.set(date);
        this.results.set(results);
        this.data.saved();
        this.focus('[data-testid="results-close"]');
      });
  }

  /**
   * Never fails, so one center does not stop the others. The dates are read first: adding a date
   * twice succeeds, so the answer does not tell that the center was already closed.
   */
  private closeIn(center: SchedulerCenter, date: LocalDate): Observable<CenterResult> {
    const result = (outcome: CenterResult['outcome'], count = 0) => ({ center, outcome, count });
    return this.api.closedDates(center.id).pipe(
      switchMap((closed) =>
        closed.some((item) => item.date === date)
          ? of(result('already'))
          : this.api.addClosedDate(center.id, date).pipe(map(() => result('closed'))),
      ),
      catchError((error: unknown) => {
        const count = affectedCountOf(error);
        return of(count === null ? result('failed') : result('refused', count));
      }),
    );
  }

  /** Focuses the element once the current change is on the page. */
  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
