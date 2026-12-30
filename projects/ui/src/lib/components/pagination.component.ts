import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Page sizes offered by default. */
export const CLG_PAGE_SIZES: readonly number[] = [20, 50, 100];

let nextId = 0;

/**
 * Previous / next paging for a server-paged list: "Page x of y", the total and the page size.
 * `page` is 0-based, as in Spring pages. Native buttons and select, so Tab / Enter / Space and
 * the arrow keys on the select work; logical spacing and mirrored arrows for RTL.
 * The parent owns the state: on (pageChange) or (sizeChange) it loads and sets the inputs; a new
 * size starts again at page 0.
 * `<clg-pagination [page]="page()" [size]="size()" [totalElements]="total()" [totalPages]="pages()"
 *   (pageChange)="go($event)" (sizeChange)="resize($event)" />`
 */
@Component({
  selector: 'clg-pagination',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav
      class="flex flex-wrap items-center gap-3 text-sm text-ink-700"
      data-testid="pagination"
      [attr.aria-label]="'common.pagination.label' | transloco"
    >
      <p class="font-medium" data-testid="pagination-total">
        {{ 'common.pagination.total' | transloco: { total: totalElements() } }}
      </p>
      <div class="flex items-center gap-2">
        <label class="text-ink-600" [for]="id">{{ 'common.pagination.size' | transloco }}</label>
        <select
          class="min-h-10 rounded-md border border-ink-400 bg-surface px-2 py-1 dense:min-h-0 text-sm text-ink-900 disabled:bg-ink-100 focus-visible:outline-2 focus-visible:outline-forest-700"
          data-testid="pagination-size"
          [id]="id"
          [disabled]="disabled()"
          (change)="onSize($event)"
        >
          @for (option of sizes(); track option) {
            <option [value]="option" [selected]="option === size()">{{ option }}</option>
          }
        </select>
      </div>
      <div class="ms-auto flex items-center gap-2">
        <button
          type="button"
          class="inline-flex min-h-10 items-center gap-1 rounded-md dense:min-h-0 border border-ink-300 bg-surface px-3 py-1.5 font-medium text-ink-800 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-forest-700"
          data-testid="pagination-previous"
          [disabled]="disabled() || !hasPrevious()"
          (click)="go(page() - 1)"
        >
          <svg
            class="size-4 rtl:-scale-x-100"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M11.78 5.22a.75.75 0 0 1 0 1.06L8.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z"
              clip-rule="evenodd"
            />
          </svg>
          {{ 'common.pagination.previous' | transloco }}
        </button>
        <span aria-live="polite" data-testid="pagination-page">
          {{ 'common.pagination.page' | transloco: { page: page() + 1, pages: pages() } }}
        </span>
        <button
          type="button"
          class="inline-flex min-h-10 items-center gap-1 rounded-md dense:min-h-0 border border-ink-300 bg-surface px-3 py-1.5 font-medium text-ink-800 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-forest-700"
          data-testid="pagination-next"
          [disabled]="disabled() || !hasNext()"
          (click)="go(page() + 1)"
        >
          {{ 'common.pagination.next' | transloco }}
          <svg
            class="size-4 rtl:-scale-x-100"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
              clip-rule="evenodd"
            />
          </svg>
        </button>
      </div>
    </nav>
  `,
})
export class ClgPagination {
  /** Current page, 0-based. */
  readonly page = input(0);
  readonly size = input(CLG_PAGE_SIZES[0]);
  readonly totalElements = input(0);
  readonly totalPages = input(0);
  readonly sizes = input<readonly number[]>(CLG_PAGE_SIZES);
  /** E.g. while a page loads. */
  readonly disabled = input(false);

  readonly pageChange = output<number>();
  readonly sizeChange = output<number>();

  protected readonly id = `clg-pagination-size-${nextId++}`;
  /** At least 1, so an empty list reads "Page 1 of 1". */
  protected readonly pages = computed(() => Math.max(this.totalPages(), 1));
  protected readonly hasPrevious = computed(() => this.page() > 0);
  protected readonly hasNext = computed(() => this.page() + 1 < this.totalPages());

  protected go(page: number): void {
    if (page >= 0 && page < this.pages() && page !== this.page()) {
      this.pageChange.emit(page);
    }
  }

  protected onSize(event: Event): void {
    const size = Number((event.target as HTMLSelectElement).value);
    if (size !== this.size()) {
      this.sizeChange.emit(size);
    }
  }
}
