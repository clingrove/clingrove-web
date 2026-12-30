import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ClgCheckChip } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { SLOT_MINUTES } from './week-hours';

let nextId = 0;

/** The slot lengths as radio chips, with "Center default" first when `defaultMinutes` is given. */
@Component({
  selector: 'clg-slot-picker',
  imports: [ClgCheckChip, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      class="flex flex-col gap-3"
      role="radiogroup"
      data-testid="slot"
      [attr.aria-labelledby]="id + '-label'"
      [attr.aria-invalid]="error() ? true : null"
      [attr.aria-describedby]="error() ? id + '-hint ' + id + '-error' : id + '-hint'"
    >
      <div class="flex flex-col gap-0.5">
        <h4 class="font-semibold text-ink-900" [id]="id + '-label'">
          {{ labelKey() | transloco }}
        </h4>
        <p class="text-sm text-ink-600" [id]="id + '-hint'">{{ hintKey() | transloco }}</p>
      </div>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-2 sm:flex sm:flex-wrap">
        @if (defaultMinutes(); as minutes) {
          <label clgCheckChip class="whitespace-nowrap max-sm:col-span-full">
            <input
              type="radio"
              value="default"
              [name]="id"
              [checked]="value() === 'default'"
              (change)="picked.emit('default')"
            />
            <span>{{ 'scheduler.configuration.slots.default' | transloco: { minutes } }}</span>
          </label>
        }
        @for (minutes of slotMinutes; track minutes) {
          <label clgCheckChip class="whitespace-nowrap">
            <input
              type="radio"
              [name]="id"
              [value]="minutes"
              [checked]="value() === minutes"
              (change)="picked.emit(minutes)"
            />
            <span>{{ 'scheduler.configuration.slots.' + minutes | transloco }}</span>
          </label>
        }
      </div>
      @if (error(); as message) {
        <p class="text-sm text-danger-700" data-testid="slot-error" [id]="id + '-error'">
          {{ message }}
        </p>
      }
    </div>
  `,
})
export class SlotPicker {
  readonly labelKey = input.required<string>();
  readonly hintKey = input.required<string>();
  /** null: nothing chosen. */
  readonly value = input.required<number | 'default' | null>();
  /** The center's slot length, offered as "Center default". */
  readonly defaultMinutes = input<number | null>(null);
  /** Already translated. */
  readonly error = input<string | null>(null);
  readonly picked = output<number | 'default'>();

  protected readonly id = `clg-slot-${nextId++}`;
  protected readonly slotMinutes = SLOT_MINUTES;
}
