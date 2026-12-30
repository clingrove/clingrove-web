import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { TODAY } from '../configuration/closed-dates';
import { buildMonthGrid } from './month-grid';
import { ScheduleStore } from './schedule.store';
import { specialtyColor } from './specialty-colors';

/** One month with the booked counts of each day, no patients. A day opens in the day view. */
@Component({
  selector: 'clg-month-view',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container block' },
  template: `
    @if (grid(); as grid) {
      <div
        class="overflow-hidden rounded-lg border border-ink-200 bg-surface"
        role="table"
        data-testid="month-view"
        [attr.aria-label]="'scheduler.schedule.monthView.label' | transloco"
      >
        <div class="grid grid-cols-7 bg-ink-50" role="row">
          @for (weekday of grid.weekdays; track $index) {
            <div
              class="min-w-0 truncate p-1 text-start text-xs font-semibold text-ink-600 @3xl:p-2"
              role="columnheader"
              data-testid="month-weekday"
            >
              {{ weekday }}
            </div>
          }
        </div>
        @for (week of grid.weeks; track week.id) {
          <div class="grid grid-cols-7" role="row" data-testid="month-week">
            @for (day of week.days; track $index) {
              <div
                class="min-w-0 border-t border-ink-200 not-first:border-s"
                role="cell"
                data-testid="month-cell"
              >
                @if (day) {
                  <button
                    class="relative flex size-full min-h-16 cursor-pointer flex-col gap-1 p-1 text-start text-xs text-ink-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 @3xl:min-h-32 @3xl:p-2"
                    type="button"
                    data-testid="month-day"
                    [class]="day.closed ? 'bg-ink-100 hover:bg-ink-200' : 'hover:bg-ink-50'"
                    [attr.data-date]="day.date"
                    [attr.aria-current]="day.today ? 'date' : null"
                    (click)="store.openDay(day.date)"
                  >
                    <!-- With the lines below it, the name of the button. -->
                    <span class="sr-only" data-testid="day-label">{{
                      'scheduler.schedule.monthView.day.' + (day.closed ? 'closed' : 'open')
                        | transloco: { date: day.label, total: day.total }
                    }}</span>
                    <span
                      aria-hidden="true"
                      class="flex h-6 items-center self-start text-sm font-semibold"
                      data-testid="day-number"
                      [class]="
                        day.today
                          ? 'w-6 justify-center rounded-full bg-forest-700 text-white'
                          : 'text-ink-900'
                      "
                      >{{ day.number }}</span
                    >
                    @if (day.closed) {
                      <span
                        class="-me-1 truncate font-semibold @3xl:me-0"
                        aria-hidden="true"
                        data-testid="day-closed"
                        >{{ 'scheduler.schedule.monthView.closed' | transloco }}</span
                      >
                    }
                    @if (!day.closed || day.total > 0) {
                      <span
                        class="tabular-nums @3xl:hidden"
                        aria-hidden="true"
                        data-testid="day-total"
                        [class]="
                          day.total > 0
                            ? 'text-sm font-semibold text-ink-900'
                            : 'text-xs text-ink-500'
                        "
                        >{{ day.total }}</span
                      >
                    }
                    @if (day.total > 0) {
                      <span class="hidden w-full flex-col gap-1 @3xl:flex" data-testid="day-lines">
                        @for (line of day.lines; track line.id) {
                          <span
                            class="flex w-full justify-between gap-1 rounded-sm border border-s-4 px-1.5 leading-5"
                            data-testid="day-line"
                            [attr.data-id]="line.id"
                            [class]="
                              color(line.specialtyIndex).heading +
                              ' ' +
                              color(line.specialtyIndex).border
                            "
                          >
                            <span class="truncate">{{ line.name }}&ngsp;</span>
                            <span class="font-semibold tabular-nums">{{ line.booked }}</span>
                          </span>
                        }
                        @if (day.more > 0) {
                          <span class="font-semibold" data-testid="day-more">{{
                            'scheduler.schedule.monthView.more' | transloco: { count: day.more }
                          }}</span>
                        }
                      </span>
                    }
                  </button>
                }
              </div>
            }
          </div>
        }
      </div>
    }
  `,
})
export class MonthView {
  protected readonly store = inject(ScheduleStore);
  private readonly language = inject(LanguageService);
  private readonly today = inject(TODAY);

  protected readonly grid = computed(() => {
    const schedule = this.store.schedule();
    return (
      schedule &&
      buildMonthGrid(schedule, this.store.columnGroups(), this.today(), this.language.language())
    );
  });

  protected readonly color = specialtyColor;
}
