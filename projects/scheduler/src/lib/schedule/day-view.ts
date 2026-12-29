import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { buildDayGrid } from './day-grid';
import { ScheduleStore } from './schedule.store';

/** Height of one minute: the shortest slot, 10 minutes, has room for one line of small text. */
const REM_PER_MINUTE = 0.125;
const AXIS_REM = 4;
const COLUMN_REM = 14;

/** Whole class names, so Tailwind finds them. The tokens are in the theme of @clingrove/ui. */
const SPECIALTY_COLORS = [
  { heading: 'bg-specialty-1-soft text-specialty-1', border: 'border-specialty-1' },
  { heading: 'bg-specialty-2-soft text-specialty-2', border: 'border-specialty-2' },
  { heading: 'bg-specialty-3-soft text-specialty-3', border: 'border-specialty-3' },
  { heading: 'bg-specialty-4-soft text-specialty-4', border: 'border-specialty-4' },
  { heading: 'bg-specialty-5-soft text-specialty-5', border: 'border-specialty-5' },
  { heading: 'bg-specialty-6-soft text-specialty-6', border: 'border-specialty-6' },
  { heading: 'bg-specialty-7-soft text-specialty-7', border: 'border-specialty-7' },
  { heading: 'bg-specialty-8-soft text-specialty-8', border: 'border-specialty-8' },
] as const;

let nextId = 0;

/**
 * One day, a column per doctor on a shared time axis. Read-only. A table for screen readers: one
 * row whose cells hold a list of the doctor's day, named by the column headers.
 */
@Component({
  selector: 'clg-day-view',
  imports: [NgTemplateOutlet, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (grid(); as grid) {
      @let grouped = grid.headings.length > 0;
      @let freeText = 'scheduler.schedule.dayView.free' | transloco;
      @let busyText = 'scheduler.schedule.dayView.status.BOOKED' | transloco;
      <div
        class="max-h-[75vh] overflow-auto rounded-lg border border-ink-200 bg-surface shadow-sm focus-visible:outline-2 focus-visible:outline-forest-700"
        role="region"
        tabindex="0"
        data-testid="day-view"
        [attr.aria-label]="'scheduler.schedule.dayView.label' | transloco"
      >
        <div
          class="grid"
          role="table"
          [attr.aria-label]="'scheduler.schedule.dayView.label' | transloco"
          [style.grid-template-columns]="template()"
          [style.min-width.rem]="minWidth()"
        >
          <div class="contents" role="rowgroup">
            <div class="contents" role="row">
              <div
                class="sticky start-0 top-0 z-30 flex items-end border-e border-b border-ink-200 bg-ink-50 p-2 text-xs text-ink-600"
                role="columnheader"
                data-testid="time-header"
                [class.row-span-2]="grouped"
                [attr.aria-rowspan]="grouped ? 2 : null"
              >
                {{ 'scheduler.schedule.dayView.time' | transloco }}
              </div>
              @for (heading of grid.headings; track heading.id) {
                <div
                  class="sticky top-0 z-20 h-9 border-e border-b border-ink-200 text-sm leading-9 font-semibold"
                  role="columnheader"
                  data-testid="day-heading"
                  [class]="
                    heading.specialtyIndex === null
                      ? 'bg-ink-50 text-ink-900'
                      : color(heading.specialtyIndex).heading
                  "
                  [id]="headingId(heading.id)"
                  [attr.aria-colspan]="heading.span"
                  [style.grid-column]="'span ' + heading.span"
                >
                  <!-- Stays in sight while its doctors scroll by. -->
                  <span class="sticky start-16 inline-block max-w-56 truncate px-3">{{
                    heading.title
                  }}</span>
                </div>
              }
              @if (!grouped) {
                @for (column of grid.columns; track column.id) {
                  <ng-container
                    [ngTemplateOutlet]="header"
                    [ngTemplateOutletContext]="{ column }"
                  />
                }
              }
            </div>
            @if (grouped) {
              <div class="contents" role="row">
                @for (column of grid.columns; track column.id) {
                  <ng-container
                    [ngTemplateOutlet]="header"
                    [ngTemplateOutletContext]="{ column }"
                  />
                }
              </div>
            }
          </div>
          <div class="contents" role="rowgroup">
            <div class="contents" role="row">
              <div
                class="sticky start-0 z-10 border-e border-ink-200 bg-ink-50"
                role="cell"
                data-testid="time-axis"
                [style.height.rem]="rem(grid.axis.end - grid.axis.start)"
              >
                @for (tick of grid.axis.ticks; track tick.minute) {
                  <span
                    class="absolute inset-x-0 border-t border-ink-200 px-2 text-xs leading-4 text-ink-600 tabular-nums"
                    data-testid="tick"
                    [style.top.rem]="rem(tick.minute - grid.axis.start)"
                    >{{ tick.label }}</span
                  >
                }
              </div>
              @for (column of grid.columns; track column.id; let i = $index) {
                <div
                  class="relative z-0 min-w-0 border-e border-ink-200"
                  role="cell"
                  data-testid="day-column"
                  [attr.data-id]="column.id"
                >
                  <ul [attr.aria-labelledby]="labelledBy(i)">
                    @for (block of column.blocks; track block.id) {
                      <li
                        class="absolute inset-x-0"
                        [attr.data-testid]="block.kind"
                        [class.z-10]="block.kind === 'appointment' || block.kind === 'busy'"
                        [style.top.rem]="rem(block.start - grid.axis.start)"
                        [style.height.rem]="rem(block.end - block.start)"
                      >
                        @switch (block.kind) {
                          @case ('grey') {
                            <div
                              class="h-full overflow-hidden bg-ink-100 px-2 text-xs leading-5 text-ink-700"
                              [attr.data-reason]="block.reason"
                              [style.padding-top.rem]="rem(block.labelStart - block.start)"
                            >
                              {{ 'scheduler.schedule.dayView.grey.' + block.reason | transloco }}
                            </div>
                          }
                          @case ('free') {
                            <div
                              class="flex h-full gap-2 overflow-hidden border-b border-ink-200 px-2 text-xs leading-4 whitespace-nowrap text-ink-600"
                            >
                              <span class="tabular-nums">{{ block.time }}&ngsp;</span>
                              <span>{{ freeText }}</span>
                            </div>
                          }
                          @case ('busy') {
                            <div class="h-full px-1 pb-px">
                              <div
                                class="flex h-full gap-2 overflow-hidden rounded-sm border border-s-4 bg-surface px-1.5 text-xs leading-4 whitespace-nowrap text-ink-900"
                                [class]="color(column.specialtyIndex).border"
                              >
                                <span class="tabular-nums">{{ block.time }}&ngsp;</span>
                                <span class="font-semibold">{{ busyText }}</span>
                              </div>
                            </div>
                          }
                          @case ('appointment') {
                            @let status =
                              'scheduler.schedule.dayView.status.' + block.status | transloco;
                            @let label =
                              'scheduler.schedule.dayView.card'
                                | transloco
                                  : {
                                      patient: block.patient,
                                      time: block.time,
                                      doctor: column.doctor,
                                      status,
                                    };
                            @let minutes = block.end - block.start;
                            <div class="h-full px-1 pb-px" [attr.title]="label">
                              <span class="sr-only" data-testid="card-label">{{ label }}</span>
                              <div
                                class="h-full overflow-hidden rounded-sm border border-s-4 px-1.5 text-xs leading-4"
                                aria-hidden="true"
                                data-testid="card"
                                [class]="
                                  color(column.specialtyIndex).heading +
                                  ' ' +
                                  color(column.specialtyIndex).border
                                "
                              >
                                <!-- 16px a line: one line below 20 minutes, two below 30. -->
                                @if (minutes < 30) {
                                  <div class="flex gap-1.5 whitespace-nowrap">
                                    <span class="min-w-0 flex-1 truncate font-semibold">{{
                                      block.patient
                                    }}</span>
                                    <span class="tabular-nums">{{ block.time }}</span>
                                    @if (minutes < 20) {
                                      <span>{{ status }}</span>
                                    }
                                  </div>
                                  @if (minutes >= 20) {
                                    <div class="flex gap-1.5 whitespace-nowrap">
                                      <span class="min-w-0 flex-1 truncate">{{
                                        column.doctor
                                      }}</span>
                                      <span>{{ status }}</span>
                                    </div>
                                  }
                                } @else {
                                  <div class="truncate font-semibold">{{ block.patient }}</div>
                                  <div class="flex justify-between gap-1.5 whitespace-nowrap">
                                    <span class="tabular-nums">{{ block.time }}</span>
                                    <span>{{ status }}</span>
                                  </div>
                                  <div class="truncate">{{ column.doctor }}</div>
                                }
                              </div>
                            </div>
                          }
                        }
                      </li>
                    }
                  </ul>
                </div>
              }
            </div>
          </div>
        </div>
      </div>

      <ng-template #header let-column="column">
        <div
          class="sticky z-20 flex min-w-0 flex-col border-e border-t-4 border-b border-e-ink-200 border-b-ink-200 bg-surface px-3 py-2 text-xs text-ink-600"
          role="columnheader"
          data-testid="doctor-header"
          [class]="color(column.specialtyIndex).border + (grouped ? ' top-9' : ' top-0')"
          [id]="doctorId(column.id)"
          [attr.data-id]="column.id"
        >
          <span class="text-sm font-semibold text-ink-900" data-testid="doctor-name">{{
            column.doctor
          }}</span>
          @if (showSpecialty()) {
            <span data-testid="doctor-specialty">{{ column.specialty }}</span>
          }
          <span class="flex flex-wrap gap-x-2 tabular-nums" data-testid="doctor-hours">
            @for (hours of column.hours; track hours) {
              <span>{{ hours }}</span>
            } @empty {
              <span>{{ 'scheduler.schedule.dayView.grey.' + column.state | transloco }}</span>
            }
          </span>
          <span data-testid="doctor-slot">{{
            'scheduler.schedule.dayView.slot' | transloco: { minutes: column.slotMinutes }
          }}</span>
        </div>
      </ng-template>
    }
  `,
})
export class DayView {
  private readonly store = inject(ScheduleStore);
  private readonly language = inject(LanguageService);
  private readonly id = `clg-day-${nextId++}`;

  protected readonly grid = computed(() => {
    const schedule = this.store.schedule();
    return schedule && buildDayGrid(schedule, this.store.columnGroups(), this.language.language());
  });
  /** Under a specialty heading the name would only repeat it. */
  protected readonly showSpecialty = computed(() => this.store.groupBy() !== 'specialty');
  private readonly columnCount = computed(() => this.grid()?.columns.length ?? 0);
  protected readonly template = computed(
    () => `${AXIS_REM}rem repeat(${this.columnCount()}, minmax(0, 1fr))`,
  );
  /** Below it the columns scroll inside the grid. */
  protected readonly minWidth = computed(() => AXIS_REM + COLUMN_REM * this.columnCount());
  /** The IDs of the headers over each column. */
  private readonly headerIds = computed(() => {
    const { headings = [], columns = [] } = this.grid() ?? {};
    const over = headings.flatMap(({ id, span }) => Array<string>(span).fill(this.headingId(id)));
    return columns.map(({ id }, i) => [over[i], this.doctorId(id)].filter(Boolean).join(' '));
  });

  protected rem(minutes: number): number {
    return minutes * REM_PER_MINUTE;
  }

  protected color(specialtyIndex: number) {
    return SPECIALTY_COLORS[specialtyIndex % SPECIALTY_COLORS.length];
  }

  protected headingId(id: string): string {
    return `${this.id}-group-${id}`;
  }

  protected doctorId(id: string): string {
    return `${this.id}-doctor-${id}`;
  }

  protected labelledBy(column: number): string {
    return this.headerIds()[column];
  }
}
