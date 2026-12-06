import {
  ChangeDetectionStrategy,
  Component,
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

/** Labelled native select with error text, like ClgInput. Works with Angular forms. */
@Component({
  selector: 'clg-select',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ClgSelect), multi: true },
  ],
  template: `
    <div class="flex flex-col gap-1">
      @if (labelKey()) {
        <label class="text-sm font-medium text-ink-700" [for]="id">
          {{ labelKey() | transloco }}
        </label>
      }
      <select
        class="rounded-md border bg-surface px-3 py-2 text-sm text-ink-900 disabled:bg-ink-100 disabled:text-ink-600 focus-visible:outline-2 focus-visible:outline-forest-700"
        [class.border-danger-600]="shownError()"
        [class.border-ink-400]="!shownError()"
        [id]="id"
        [attr.name]="field() || null"
        [attr.aria-invalid]="shownError() ? true : null"
        [attr.aria-describedby]="shownError() ? id + '-error' : null"
        [disabled]="disabled()"
        (change)="onSelect($event)"
        (blur)="onTouched()"
      >
        @if (placeholderKey()) {
          <option value="" [selected]="value() === ''">{{ placeholderKey() | transloco }}</option>
        }
        @for (option of options(); track option.value) {
          <option [value]="option.value" [selected]="option.value === value()">
            {{ option.label ?? (option.labelKey ?? '' | transloco) }}
          </option>
        }
      </select>
      @if (shownError(); as message) {
        <p class="text-xs text-danger-700" [id]="id + '-error'" data-testid="select-error">
          {{ message }}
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

  protected readonly id = `clg-select-${nextId++}`;
  protected readonly value = signal('');
  protected readonly disabled = signal(false);
  protected readonly shownError = computed(
    () => this.error() ?? (this.field() ? this.formErrors.errors()[this.field()] : null) ?? null,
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
