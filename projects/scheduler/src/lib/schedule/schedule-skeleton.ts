import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ScheduleView } from './schedule-range';

/** In the shape of the calendar while it loads, so the page does not collapse and jump. */
@Component({
  selector: 'clg-schedule-skeleton',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container flex min-h-0 flex-col' },
  template: `
    <p class="sr-only" role="status">{{ 'common.loading' | transloco }}</p>
    <div
      class="flex min-h-0 flex-col overflow-hidden rounded-lg border border-ink-200 bg-surface shadow-sm"
      aria-hidden="true"
      [class]="view() === 'month' ? '' : 'h-[60rem] max-md:h-[75vh]'"
    >
      @if (view() === 'month') {
        <div class="h-7 bg-ink-50 @3xl:h-9"></div>
        @for (week of weeks; track week) {
          <div class="grid h-16 shrink-0 grid-cols-7 border-t border-ink-200 @3xl:h-32">
            @for (day of days; track day) {
              <div class="border-ink-200 p-1 not-first:border-s @3xl:p-2">
                <div class="size-6 rounded-full" [class]="bar"></div>
              </div>
            }
          </div>
        }
      } @else {
        <div class="flex h-20 shrink-0 border-b border-ink-200 bg-ink-50">
          <div class="shrink-0 border-e border-ink-200" [class]="axis()"></div>
          @for (column of columns; track column) {
            <div class="w-48 shrink-0 grow border-e border-ink-200 p-3">
              <div class="h-4 w-28 rounded-md" [class]="bar"></div>
            </div>
          }
        </div>
        @for (row of days; track row) {
          <div class="flex h-28 shrink-0 border-b border-ink-200">
            <div class="shrink-0 border-e border-ink-200 bg-ink-50 p-2" [class]="axis()">
              <div class="h-4 rounded-md" [class]="bar"></div>
            </div>
            @for (column of columns; track column) {
              <div class="w-48 shrink-0 grow border-e border-ink-200 p-2">
                <div class="h-10 rounded-md" [class]="bar"></div>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class ScheduleSkeleton {
  readonly view = input.required<ScheduleView>();

  protected readonly bar = 'animate-pulse bg-ink-100 motion-reduce:animate-none';
  /** As wide as the first column of the day and of the week. */
  protected readonly axis = computed(() => (this.view() === 'day' ? 'w-16' : 'w-28'));
  protected readonly weeks = [1, 2, 3, 4, 5];
  protected readonly days = [1, 2, 3, 4, 5, 6, 7];
  protected readonly columns = [1, 2, 3, 4, 5];
}
