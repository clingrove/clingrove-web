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
      <div class="overflow-x-auto rounded-md border border-ink-200 bg-surface">
        <table class="w-full text-start text-sm">
          <thead class="bg-ink-50 text-ink-700">
            <tr>
              @for (column of columns(); track column.key) {
                <th scope="col" class="px-4 py-2 text-start font-semibold">
                  {{ column.headerKey | transloco }}
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track trackBy()(row, $index)) {
              <tr class="border-t border-ink-200 hover:bg-forest-50/60" data-testid="table-row">
                @for (column of columns(); track column.key) {
                  <td class="px-4 py-2">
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
