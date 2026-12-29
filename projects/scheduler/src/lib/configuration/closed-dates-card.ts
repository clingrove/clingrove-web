import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgButton,
  ClgConfirmService,
  ClgDialogService,
  ClgEmptyState,
  ClgProgressBar,
  ClgSectionCard,
  ToastService,
  WriteErrors,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subscription, filter, switchMap, tap } from 'rxjs';

import { SchedulerApi } from '../data/scheduler-api';
import { SchedulerCenter } from '../data/scheduler-centers';
import { LocalDate } from '../data/scheduler.models';
import { ClosedDateDialog, ClosedDateDialogData } from './closed-date-dialog';
import { TODAY, dateLabel } from './closed-dates';

/** "Closed dates": the upcoming dates one center is closed on, besides its weekly closed days. */
@Component({
  selector: 'clg-closed-dates-card',
  imports: [ClgAlert, ClgButton, ClgEmptyState, ClgProgressBar, ClgSectionCard, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <clg-section-card titleKey="scheduler.configuration.closedDates.title">
      <button
        #addButton
        clgButton
        clgSectionCardActions
        type="button"
        data-testid="add-closed-date"
        [disabled]="!dates()"
        (click)="add()"
      >
        {{ 'scheduler.configuration.closedDates.add' | transloco }}
      </button>
      @if (loadFailed()) {
        <clg-alert data-testid="closed-dates-error">
          {{ 'scheduler.configuration.loadFailed' | transloco }}
        </clg-alert>
        <div>
          <button clgButton type="button" data-testid="retry-closed-dates" (click)="load()">
            {{ 'scheduler.configuration.retry' | transloco }}
          </button>
        </div>
      } @else if (!dates()) {
        <clg-progress-bar />
      } @else if (upcoming().length === 0) {
        <clg-empty-state
          data-testid="no-closed-dates"
          titleKey="scheduler.configuration.closedDates.empty.title"
          messageKey="scheduler.configuration.closedDates.empty.message"
        />
      } @else {
        <ul class="flex flex-col divide-y divide-ink-200 border-y border-ink-200">
          @for (item of upcoming(); track item.date) {
            <li
              class="flex items-center justify-between gap-3 py-2"
              data-testid="closed-date-row"
              [attr.data-date]="item.date"
            >
              <span class="text-ink-900">{{ item.label }}</span>
              <button
                clgButton
                type="button"
                variant="danger-ghost"
                data-testid="remove-closed-date"
                [attr.aria-label]="
                  'scheduler.configuration.closedDates.removeDate' | transloco: { date: item.label }
                "
                [attr.aria-disabled]="removing() ? true : null"
                (click)="remove(item.date, item.label)"
              >
                {{ 'scheduler.configuration.closedDates.remove' | transloco }}
              </button>
            </li>
          }
        </ul>
      }
    </clg-section-card>
  `,
})
export class ClosedDatesCard {
  private readonly api = inject(SchedulerApi);
  private readonly language = inject(LanguageService);
  private readonly dialogs = inject(ClgDialogService);
  private readonly confirm = inject(ClgConfirmService);
  private readonly toasts = inject(ToastService);
  private readonly writeErrors = inject(WriteErrors);
  private readonly today = inject(TODAY);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly addButton = viewChild.required<ElementRef<HTMLButtonElement>>('addButton');

  readonly centerId = input.required<string>();
  /** The centers of "Apply to all centers". */
  readonly centers = input.required<readonly SchedulerCenter[]>();

  /** Every closed date of the center; null until they are read. */
  protected readonly dates = signal<readonly LocalDate[] | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly removing = signal(false);
  protected readonly upcoming = computed(() => {
    const today = this.today();
    const language = this.language.language();
    return (this.dates() ?? [])
      .filter((date) => date >= today)
      .sort()
      .map((date) => ({ date, label: dateLabel(date, language) }));
  });

  /** The running load; a new one replaces it. */
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.centerId();
      untracked(() => {
        this.dates.set(null);
        this.load();
      });
    });
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  /** Reads the dates again; the ones on the page stay until then. */
  protected load(): void {
    this.request?.unsubscribe();
    this.loadFailed.set(false);
    this.request = this.api.closedDates(this.centerId()).subscribe({
      next: (closed) => this.dates.set(closed.map((item) => item.date)),
      error: () => {
        this.dates.set(null);
        this.loadFailed.set(true);
      },
    });
  }

  protected add(): void {
    const data: ClosedDateDialogData = {
      centerId: this.centerId(),
      centers: this.centers(),
      closed: this.dates() ?? [],
      saved: () => this.load(),
    };
    this.dialogs.open(ClosedDateDialog, {
      ...ClosedDateDialog.config,
      data,
      // The app provides SchedulerApi on the route, which a dialog does not see by itself.
      injector: this.injector,
    });
  }

  protected remove(date: LocalDate, label: string): void {
    if (this.removing()) {
      return;
    }
    const centerId = this.centerId();
    this.confirm
      .ask({
        titleKey: 'scheduler.configuration.closedDates.confirm.title',
        messageKey: 'scheduler.configuration.closedDates.confirm.message',
        confirmKey: 'scheduler.configuration.closedDates.remove',
        params: { date: label },
        danger: true,
      })
      .pipe(
        filter((confirmed) => confirmed),
        tap(() => this.removing.set(true)),
        switchMap(() => this.api.removeClosedDate(centerId, date)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.removing.set(false);
          this.toasts.success('scheduler.configuration.closedDates.removed');
          // The pressed button goes away with its row.
          this.addButton().nativeElement.focus();
          this.load();
        },
        error: (error: unknown) => {
          this.removing.set(false);
          if (this.writeErrors.handle(error).onField) {
            this.toasts.error({
              messageKey: 'scheduler.configuration.closedDates.errors.rejected',
            });
          }
          // Someone else already removed it: show the list as it is now.
          if (error instanceof HttpErrorResponse && error.status === 404) {
            this.load();
          }
        },
      });
  }
}
