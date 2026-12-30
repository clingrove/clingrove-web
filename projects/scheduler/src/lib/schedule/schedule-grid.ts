import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  input,
  numberAttribute,
} from '@angular/core';

import { ScheduleColumn, ScheduleHeading } from './schedule-columns';
import { specialtyColor } from './specialty-colors';

/** The least: room for a name beside "Needs rebooking" on a card of one line. */
const COLUMN_REM = 12;

let nextId = 0;

/**
 * The frame of the day and the week view: a table with a column per doctor that scrolls inside
 * itself, its column headers and its first column always in sight. It shrinks to the height that a
 * flex parent leaves it, so its sideways scrollbar is on the screen. The content is the body: one
 * `display: contents` element per row, with a cell for the first column and one per doctor.
 */
@Component({
  selector: 'clg-schedule-grid',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col' },
  template: `
    <div
      class="overflow-auto max-md:max-h-[75vh] rounded-lg border border-ink-200 bg-surface shadow-sm focus-visible:outline-2 focus-visible:outline-forest-700"
      role="region"
      tabindex="0"
      data-testid="schedule-grid"
      [attr.aria-label]="label()"
    >
      <div
        class="grid"
        role="table"
        [attr.aria-label]="label()"
        [style.grid-template-columns]="template()"
        [style.min-width.rem]="minWidth()"
      >
        <div class="contents" role="rowgroup">
          <div class="contents" role="row">
            <div
              class="sticky start-0 top-0 z-30 flex items-end border-e border-b border-ink-200 bg-ink-50 p-2 text-xs text-ink-600"
              role="columnheader"
              data-testid="corner-header"
              [class.row-span-2]="grouped()"
              [attr.aria-rowspan]="grouped() ? 2 : null"
            >
              {{ corner() }}
            </div>
            @for (heading of headings(); track heading.id) {
              <div
                class="sticky top-0 z-20 flex h-9 items-center border-e-2 border-b border-e-ink-400 border-b-ink-200 text-sm font-semibold"
                role="columnheader"
                data-testid="column-heading"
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
                <span
                  class="sticky inline-block max-w-56 truncate px-3"
                  [style.inset-inline-start.rem]="axisRem()"
                  >{{ heading.title }}</span
                >
              </div>
            }
            @if (!grouped()) {
              <ng-container [ngTemplateOutlet]="headers" />
            }
          </div>
          @if (grouped()) {
            <div class="contents" role="row">
              <ng-container [ngTemplateOutlet]="headers" />
            </div>
          }
        </div>
        <div class="contents" role="rowgroup">
          <ng-content />
        </div>
      </div>
    </div>

    <ng-template #headers>
      @for (column of columns(); track column.id) {
        <div
          class="sticky z-20 flex min-w-0 flex-col border-e border-b border-e-ink-200 border-b-ink-200 bg-surface px-3 py-2 text-xs text-ink-700"
          role="columnheader"
          data-testid="doctor-header"
          [class]="headerClasses(column)"
          [id]="doctorId(column.id)"
          [attr.data-id]="column.id"
        >
          <span class="pe-6 text-sm font-semibold text-ink-900" data-testid="doctor-name">{{
            column.doctor
          }}</span>
          @if (showSpecialty()) {
            <span data-testid="doctor-specialty">{{ column.specialty }}</span>
          }
          @if (details(); as details) {
            <ng-container
              [ngTemplateOutlet]="details"
              [ngTemplateOutletContext]="{ $implicit: column }"
            />
          }
        </div>
      }
    </ng-template>
  `,
})
export class ScheduleGrid {
  readonly label = input.required<string>();
  /** The header of the first column. */
  readonly corner = input.required<string>();
  /** Width of the first column. */
  readonly axisRem = input.required({ transform: numberAttribute });
  readonly headings = input.required<readonly ScheduleHeading[]>();
  readonly columns = input.required<readonly ScheduleColumn[]>();
  /** Leave it out under specialty headings: the name would only repeat them. */
  readonly showSpecialty = input(false);
  /** More lines in a doctor's header; gets the column. */
  readonly details = input<TemplateRef<unknown>>();

  private readonly id = `clg-schedule-${nextId++}`;

  protected readonly grouped = computed(() => this.headings().length > 0);

  /** A doctor's header has no color of the specialty; a stronger line closes a block of them. */
  protected headerClasses(column: ScheduleColumn): string {
    return (
      (this.grouped() ? 'top-9' : 'top-0') + (column.groupEnd ? ' border-e-2 border-e-ink-400' : '')
    );
  }
  protected readonly template = computed(
    () => `${this.axisRem()}rem repeat(${this.columns().length}, minmax(0, 1fr))`,
  );
  /** Below it the columns scroll inside the grid. */
  protected readonly minWidth = computed(() => this.axisRem() + COLUMN_REM * this.columns().length);
  /** The IDs of the headers over each column. */
  private readonly headerIds = computed(() => {
    const over = this.headings().flatMap(({ id, span }) =>
      Array<string>(span).fill(this.headingId(id)),
    );
    return this.columns().map(({ id }, i) =>
      [over[i], this.doctorId(id)].filter(Boolean).join(' '),
    );
  });

  protected readonly color = specialtyColor;

  /** For aria-labelledby of the content of a column. */
  labelledBy(column: number): string {
    return this.headerIds()[column];
  }

  protected headingId(id: string): string {
    return `${this.id}-group-${id}`;
  }

  protected doctorId(id: string): string {
    return `${this.id}-doctor-${id}`;
  }
}
