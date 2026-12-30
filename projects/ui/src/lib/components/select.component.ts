import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';

import { FormErrorsService } from '../http/form-errors.service';

export interface ClgSelectOption {
  value: string;
  /** Translation key; ignored when `label` is given. */
  labelKey?: string;
  /** Ready label, e.g. a record name from the server. */
  label?: string;
}

let nextId = 0;

const SELECT =
  'w-full min-w-0 appearance-none truncate pe-9 text-sm leading-5 text-ink-900 dense:min-h-0 dense:py-1.5 ';
/** The label above its own box. */
const STACKED = {
  field: 'flex flex-col gap-1',
  label: 'text-sm font-medium text-ink-700',
  select:
    SELECT +
    'min-h-10 rounded-md border bg-surface py-2 ps-3 disabled:bg-ink-100 disabled:text-ink-600 focus-visible:outline-2 focus-visible:outline-forest-700',
};
/** One box around the label and the value; the box takes the border and the focus ring. */
const INLINE = {
  field:
    'flex items-center rounded-md border bg-surface transition-colors motion-reduce:transition-none hover:border-forest-700 has-disabled:bg-ink-100 has-focus-visible:outline-2 has-focus-visible:outline-forest-700',
  label: 'shrink-0 py-2 ps-3 text-sm text-ink-600 dense:py-1.5',
  select:
    SELECT +
    '-my-px min-h-10 cursor-pointer rounded-md bg-transparent py-2 ps-2 font-medium outline-none disabled:text-ink-600',
};
/** A part of a bar of filters: the bar draws the border, so the focus ring is inside. */
const JOINED_FIELD =
  'flex h-full items-center transition-colors motion-reduce:transition-none hover:bg-forest-50 has-disabled:bg-ink-100 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-forest-700' +
  ' bg-surface';

/**
 * Labelled native select with error text, like ClgInput. Works with Angular forms.
 *
 * With `inline`, for a toolbar: the label is in the box, before the value, and the box is as wide
 * as its text unless the parent sets a width. With `joined`, the same without a border of its own:
 * a part of a bar that holds several filters.
 */
@Component({
  selector: 'clg-select',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ClgSelect), multi: true },
  ],
  template: `
    <div class="flex flex-col gap-1">
      <div [class]="fieldClasses()">
        @if (labelKey()) {
          <label [class]="look().label" dir="auto" [for]="id">
            {{ labelKey() | transloco }}
          </label>
        }
        <!-- The arrow is ours, as in ClgMultiSelect: the browser draws its own in another place. -->
        <div class="relative flex min-w-0 flex-1">
          <select
            [class]="selectClasses()"
            [id]="id"
            [attr.name]="field() || null"
            [attr.aria-invalid]="shownError() ? true : null"
            [attr.aria-describedby]="shownError() ? id + '-error' : null"
            [disabled]="disabled()"
            (change)="onSelect($event)"
            (blur)="onTouched()"
          >
            @if (placeholderKey()) {
              <option value="" [selected]="value() === ''">
                {{ placeholderKey() | transloco }}
              </option>
            }
            @for (option of options(); track option.value) {
              <option [value]="option.value" [selected]="option.value === value()">
                {{ option.label ?? (option.labelKey ?? '' | transloco) }}
              </option>
            }
          </select>
          <svg
            class="pointer-events-none absolute inset-y-0 end-3 my-auto size-4 text-ink-500"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
              clip-rule="evenodd"
            />
          </svg>
        </div>
      </div>
      @if (shownError(); as message) {
        <p
          class="flex items-start gap-1.5 text-sm text-danger-700"
          dir="auto"
          [id]="id + '-error'"
          data-testid="select-error"
        >
          <svg
            class="mt-0.5 size-4 shrink-0"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
              clip-rule="evenodd"
            />
          </svg>
          <span>{{ message }}</span>
        </p>
      }
    </div>
  `,
})
export class ClgSelect implements ControlValueAccessor {
  private readonly formErrors = inject(FormErrorsService);

  readonly labelKey = input<string>();
  readonly placeholderKey = input<string>();
  readonly field = input<string>('');
  readonly options = input<readonly ClgSelectOption[]>([]);
  readonly error = input<string | null>(null);
  /** The label inside the box, for a toolbar. */
  readonly inline = input(false, { transform: booleanAttribute });
  /** The label inside, without a border: a part of a bar of filters. */
  readonly joined = input(false, { transform: booleanAttribute });
  private readonly inside = computed(() => this.inline() || this.joined());

  protected readonly id = `clg-select-${nextId++}`;
  protected readonly value = signal('');
  protected readonly disabled = signal(false);
  protected readonly shownError = computed(
    () => this.error() ?? (this.field() ? this.formErrors.errors()[this.field()] : null) ?? null,
  );

  protected readonly look = computed(() => (this.inside() ? INLINE : STACKED));
  private readonly border = computed(() =>
    this.shownError() ? 'border-danger-600' : 'border-ink-400',
  );
  /** The border is on the box when the label is in it, else on the list. */
  protected readonly fieldClasses = computed(() =>
    this.joined()
      ? JOINED_FIELD
      : this.inline()
        ? `${INLINE.field} ${this.border()}`
        : STACKED.field,
  );
  protected readonly selectClasses = computed(() =>
    this.inside() ? INLINE.select : `${STACKED.select} ${this.border()}`,
  );

  private onChange: (value: string) => void = () => undefined;
  protected onTouched: () => void = () => undefined;

  protected onSelect(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.value.set(value);
    this.onChange(value);
    if (this.field()) {
      this.formErrors.clear(this.field());
    }
  }

  writeValue(value: unknown): void {
    this.value.set(value == null ? '' : String(value));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }
}
