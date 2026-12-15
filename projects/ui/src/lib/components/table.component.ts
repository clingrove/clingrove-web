import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  contentChild,
  input,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';

import { ClgEmptyState } from './empty-state.component';

export interface ClgTableColumn<T> {
  /** Property shown in the cell, unless a cell template is given. */
  key: keyof T & string;
  headerKey: string;
  /** Cell alignment; 'end' suits dates and amounts. Default 'start'. */
  align?: 'start' | 'end';
  /** Keep the cell on one line (badges, codes, dates). */
  nowrap?: boolean;
  /** Header read by screen readers only (e.g. the row-actions column). */
  hiddenHeader?: boolean;
}

/**
 * Simple data table. Cells show `row[column.key]`; for custom cells add
 * `<ng-template #cell let-row let-column="column">`. Shows an empty state when there are no rows.
 */
@Component({
  selector: 'clg-table',
  imports: [TranslocoPipe, NgTemplateOutlet, ClgEmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rows().length === 0) {
      <clg-empty-state [titleKey]="emptyKey()" />
    } @else {
      <div class="overflow-x-auto rounded-lg border border-ink-200 bg-surface shadow-sm">
        <table class="w-full text-start text-sm tabular-nums">
          <thead class="bg-ink-50 text-ink-700">
            <tr>
              @for (column of columns(); track column.key) {
                <th
                  scope="col"
                  class="px-4 py-2.5 font-semibold"
                  [class.text-start]="column.align !== 'end'"
                  [class.text-end]="column.align === 'end'"
                  [class.whitespace-nowrap]="column.nowrap"
                >
                  <span [class.sr-only]="column.hiddenHeader">{{
                    column.headerKey | transloco
                  }}</span>
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track trackBy()(row, $index)) {
              <tr
                class="relative border-t border-ink-200 transition-colors hover:bg-forest-50/60"
                data-testid="table-row"
              >
                @for (column of columns(); track column.key) {
                  <td
                    class="px-4 py-2.5"
                    [class.text-end]="column.align === 'end'"
                    [class.whitespace-nowrap]="column.nowrap"
                  >
                    @if (cell(); as tpl) {
                      <ng-container
                        *ngTemplateOutlet="tpl; context: { $implicit: row, column: column }"
                      />
                    } @else {
                      {{ row[column.key] }}
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
})
export class ClgTable<T extends object> {
  readonly columns = input.required<readonly ClgTableColumn<T>[]>();
  readonly rows = input.required<readonly T[]>();
  readonly trackBy = input<(row: T, index: number) => unknown>((_row, index) => index);
  readonly emptyKey = input('common.empty.title');

  protected readonly cell = contentChild<TemplateRef<unknown>>('cell');
}
