import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { TODAY } from '../configuration/closed-dates';
import { AbsentBadge, greyLook } from './absent-badge';
import { REBOOKING_CARD, RebookingBadge } from './rebooking-badge';
import { ScheduleGrid } from './schedule-grid';
import { ScheduleStore } from './schedule.store';
import { specialtyColor } from './specialty-colors';
import { buildWeekGrid } from './week-grid';

/** One week, a row per day and a column per doctor. A cell opens its day in the day view. */
@Component({
  selector: 'clg-week-view',
  imports: [AbsentBadge, RebookingBadge, ScheduleGrid, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col' },
  template: `
    @if (grid(); as grid) {
      <clg-schedule-grid
        data-testid="week-view"
        axisRem="7"
        [label]="'scheduler.schedule.weekView.label' | transloco"
        [corner]="'scheduler.schedule.weekView.day' | transloco"
        [headings]="grid.headings"
        [columns]="grid.columns"
        [showSpecialty]="store.groupBy() !== 'specialty'"
      >
        @for (row of grid.rows; track row.date) {
          <div class="contents" role="row" data-testid="week-row" [attr.data-date]="row.date">
            <div
              class="sticky start-0 z-10 flex flex-col items-start border-e border-b border-ink-200 p-2 text-xs text-ink-600"
              role="rowheader"
              data-testid="week-day"
              [class]="row.today ? 'bg-today' : 'bg-ink-50'"
              [attr.aria-current]="row.today ? 'date' : null"
            >
              <span class="text-sm font-semibold text-ink-900">{{ row.weekday }}&ngsp;</span>
              <span>{{ row.dayMonth }}&ngsp;</span>
              @if (row.today) {
                <span
                  class="mt-1 rounded-sm bg-forest-700 px-1.5 leading-5 font-semibold text-white"
                  data-testid="today-mark"
                  >{{ 'scheduler.schedule.today' | transloco }}</span
                >
              }
            </div>
            @for (column of grid.columns; track column.id) {
              @let cell = row.cells[$index];
              <div
                class="min-w-0 border-e border-b border-ink-200"
                role="cell"
                [class]="
                  (column.groupEnd ? 'border-e-2 border-e-ink-400 ' : '') +
                  (row.today ? 'bg-today' : row.past ? 'bg-ink-50' : '')
                "
              >
                @if (cell) {
                  @let reason =
                    cell.reason && ('scheduler.schedule.dayView.grey.' + cell.reason | transloco);
                  @let kind = cell.reason ? 'grey' : cell.free === null ? 'past' : 'open';
                  <button
                    class="relative flex size-full min-h-20 cursor-pointer scroll-ms-28 scroll-mt-32 flex-col gap-1 p-2 text-start text-xs text-ink-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700"
                    type="button"
                    data-testid="week-cell"
                    [class]="
                      cell.reason
                        ? greyLook(cell.reason) + ' hover:bg-ink-200'
                        : 'hover:bg-ink-100/60'
                    "
                    [attr.data-id]="cell.doctorId"
                    [attr.data-reason]="cell.reason"
                    (click)="store.openDay(row.date)"
                  >
                    <!-- With the appointments below it, the name of the button. -->
                    <span class="sr-only" data-testid="cell-label">{{
                      'scheduler.schedule.weekView.cell.' + kind
                        | transloco
                          : {
                              doctor: column.doctor,
                              date: row.label,
                              reason,
                              booked: cell.booked,
                              free: cell.free,
                            }
                    }}</span>
                    @if (cell.reason === 'ABSENT') {
                      <clg-absent-badge aria-hidden="true" data-testid="cell-reason" />
                    } @else if (reason) {
                      <span
                        aria-hidden="true"
                        data-testid="cell-reason"
                        [class]="
                          cell.reason === 'OFF' ||
                          cell.reason === 'HOURS_NOT_SET' ||
                          cell.reason === 'INACTIVE'
                            ? 'text-ink-600'
                            : 'font-semibold'
                        "
                        >{{ reason }}</span
                      >
                    }
                    <!-- A past day with nothing booked has nothing to count. -->
                    @if ((!reason || cell.booked > 0) && !(row.past && cell.booked === 0)) {
                      <span class="flex flex-wrap gap-x-3" aria-hidden="true">
                        @if (cell.free !== null) {
                          <span class="font-semibold text-ink-900" data-testid="cell-free">{{
                            cell.free > 0
                              ? ('scheduler.schedule.weekView.free'
                                | transloco: { count: cell.free })
                              : ('scheduler.schedule.weekView.full' | transloco)
                          }}</span>
                        }
                        <span data-testid="cell-booked">{{
                          'scheduler.schedule.weekView.booked' | transloco: { count: cell.booked }
                        }}</span>
                      </span>
                      @if (cell.free !== null && cell.free + cell.booked > 0) {
                        <!-- How full the day is, drawn; the two counts above say it in words. -->
                        <span
                          class="block h-1 w-full overflow-hidden rounded-full bg-ink-200"
                          aria-hidden="true"
                          data-testid="cell-bar"
                        >
                          <span
                            class="block h-full rounded-full"
                            [class]="cell.free === 0 ? 'bg-capacity-full' : 'bg-capacity'"
                            [style.width.%]="(100 * cell.booked) / (cell.free + cell.booked)"
                          ></span>
                        </span>
                      }
                    }
                    @for (item of cell.appointments; track item.id) {
                      <span
                        class="flex w-full flex-wrap items-center gap-x-1.5 overflow-hidden px-2 leading-5"
                        data-testid="cell-appointment"
                        [class]="
                          item.needsRebooking ? rebookingCard : color(column.specialtyIndex).chip
                        "
                      >
                        <!-- One line: the time first for the eye, the name first for a reader. -->
                        <span class="min-w-0 flex-1 truncate font-semibold"
                          >{{ item.patient }}&ngsp;</span
                        >
                        <span class="order-first tabular-nums">{{ item.time }}</span>
                        @if (item.needsRebooking) {
                          <clg-rebooking-badge strip data-testid="cell-rebooking" />
                        }
                      </span>
                    }
                    @if (cell.more > 0) {
                      <span class="font-semibold" data-testid="cell-more">{{
                        'scheduler.schedule.weekView.more' | transloco: { count: cell.more }
                      }}</span>
                    }
                  </button>
                }
              </div>
            }
          </div>
        }
      </clg-schedule-grid>
    }
  `,
})
export class WeekView {
  protected readonly store = inject(ScheduleStore);
  private readonly language = inject(LanguageService);
  private readonly today = inject(TODAY);

  protected readonly grid = computed(() => {
    const schedule = this.store.schedule();
    return (
      schedule &&
      buildWeekGrid(
        schedule,
        this.store.columnGroups(),
        this.store.centerDays(),
        this.today(),
        this.language.language(),
      )
    );
  });

  protected readonly color = specialtyColor;
  protected readonly greyLook = greyLook;
  protected readonly rebookingCard = REBOOKING_CARD;
}
