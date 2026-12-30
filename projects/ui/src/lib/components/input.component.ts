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

let nextId = 0;

/**
 * Labelled text input with error text. The error is the `error` input if given, else the
 * server's field error for `field` from FormErrorsService. Works with Angular forms.
 */
@Component({
  selector: 'clg-input',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // `dir` and `lang` describe the text typed in the box, so only the <input> carries them: on the
  // host they would also give the label (written in the page language) the field's font and side.
  host: { '[attr.dir]': 'null', '[attr.lang]': 'null' },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ClgInput), multi: true }],
  template: `
    <div class="flex flex-col gap-1">
      @if (labelKey()) {
        <label class="text-sm font-medium text-ink-700" dir="auto" [for]="id">
          {{ labelKey() | transloco }}
        </label>
      }
      <input
        class="min-h-10 rounded-md border bg-surface px-3 py-2 text-sm dense:min-h-0 dense:py-1.5 text-ink-900 placeholder:text-ink-500 disabled:bg-ink-100 disabled:text-ink-600 focus-visible:outline-2 focus-visible:outline-forest-700"
        [class.border-danger-600]="shownError()"
        [class.border-ink-400]="!shownError()"
        [id]="id"
        [type]="type()"
        [attr.name]="field() || null"
        [attr.autocomplete]="autocomplete()"
        [attr.dir]="dir()"
        [attr.lang]="lang()"
        [attr.inputmode]="inputmode()"
        [attr.placeholder]="placeholder()"
        [attr.aria-invalid]="shownError() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [disabled]="disabled()"
        [value]="value()"
        (input)="onInput($event)"
        (blur)="onTouched()"
      />
      @if (hintKey(); as hint) {
        <p class="text-sm text-ink-600" dir="auto" [id]="id + '-hint'" data-testid="input-hint">
          {{ hint | transloco }}
        </p>
      }
      @if (shownError(); as message) {
        <p
          class="flex items-start gap-1.5 text-sm text-danger-700"
          dir="auto"
          [id]="id + '-error'"
          data-testid="input-error"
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
export class ClgInput implements ControlValueAccessor {
  private readonly formErrors = inject(FormErrorsService);

  readonly labelKey = input<string>();
  /** Field name; also the key of the server's field errors. */
  readonly field = input<string>('');
  readonly type = input<'text' | 'email' | 'tel' | 'number' | 'password' | 'date'>('text');
  readonly autocomplete = input<string>('off');
  /** Text direction of the value, e.g. ltr for phone numbers or English names in RTL pages. */
  readonly dir = input<'rtl' | 'ltr' | 'auto' | null>(null);
  readonly lang = input<string | null>(null);
  readonly inputmode = input<'text' | 'numeric' | 'tel' | 'email' | null>(null);
  readonly placeholder = input<string | null>(null);
  /** Client-side error text (already translated); wins over the server's error. */
  readonly error = input<string | null>(null);
  /** Optional help text under the field, read with it by screen readers. */
  readonly hintKey = input<string | null>(null);

  protected readonly id = `clg-input-${nextId++}`;
  protected readonly describedBy = computed(
    () =>
      [this.hintKey() ? this.id + '-hint' : null, this.shownError() ? this.id + '-error' : null]
        .filter(Boolean)
        .join(' ') || null,
  );
  protected readonly value = signal('');
  protected readonly disabled = signal(false);
  protected readonly shownError = computed(
    () => this.error() ?? (this.field() ? this.formErrors.errors()[this.field()] : null) ?? null,
  );

  private onChange: (value: string) => void = () => undefined;
  protected onTouched: () => void = () => undefined;

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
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
