import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  model,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

let nextId = 0;

/**
 * Labelled HH:mm field with error text, styled like ClgInput. The browser's own time field gives
 * typing, arrow keys and the phone's time picker. The value is empty until the time is complete.
 */
@Component({
  selector: 'clg-time-field',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="grid gap-1 sm:grid-cols-[auto_9rem] sm:items-center sm:gap-x-2">
      <label class="text-sm text-ink-600" [for]="id">
        {{ labelKey() | transloco }}
      </label>
      <input
        #box
        type="time"
        dir="ltr"
        class="min-h-11 w-full min-w-0 scroll-mt-24 scroll-mb-32 rounded-md border bg-surface px-3 py-2 text-base text-ink-900 tabular-nums transition-colors hover:border-forest-400 focus-visible:outline-2 focus-visible:outline-forest-700 max-sm:px-1.5 md:min-h-10 md:text-sm"
        [class.border-danger-600]="error()"
        [class.border-ink-400]="!error()"
        [id]="id"
        [attr.aria-invalid]="error() ? true : null"
        [attr.aria-describedby]="describedBy()"
        (input)="value.set(box.value)"
      />
      @if (hintKey(); as hint) {
        <!-- Beside the field where the row has room for it. -->
        <p
          class="text-xs text-ink-600 sm:col-start-2 lg:max-xl:col-start-3 min-[90rem]:col-start-3"
          data-testid="time-hint"
          [id]="id + '-hint'"
        >
          {{ hint | transloco }}
        </p>
      }
      @if (error(); as message) {
        <p
          class="text-sm text-danger-700 sm:col-start-2"
          data-testid="time-error"
          [id]="id + '-error'"
        >
          {{ message }}
        </p>
      }
    </div>
  `,
})
export class TimeField {
  readonly labelKey = input.required<string>();
  readonly value = model.required<string>();
  /** Already translated. */
  readonly error = input<string | null>(null);
  readonly hintKey = input<string | null>(null);

  protected readonly id = `clg-time-${nextId++}`;
  protected readonly describedBy = computed(
    () =>
      [this.hintKey() ? `${this.id}-hint` : null, this.error() ? `${this.id}-error` : null]
        .filter(Boolean)
        .join(' ') || null,
  );
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  constructor() {
    // Not a [value] binding: writing '' to a half-typed time (which reads as '') would wipe the
    // part that is already there.
    afterRenderEffect(() => {
      const value = this.value();
      const box = this.box().nativeElement;
      if (box.value !== value) {
        box.value = value;
      }
    });
  }
}
