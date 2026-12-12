import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { Center } from '../admin.models';
import { localName } from '../format';

interface Option {
  id: string;
  nameAr: string;
  nameEn: string;
  /** Assigned but inactive since: can only be removed. */
  kept: boolean;
}

/** Checkbox list of a receptionist's centers: active centers, plus assigned ones that left. */
@Component({
  selector: 'app-staff-centers',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="flex flex-col gap-2">
      <legend class="mb-1 text-sm font-medium text-ink-700">
        {{ 'admin.staff.fields.centers' | transloco }}
      </legend>
      @if (options().length === 0) {
        <p class="text-sm text-ink-600" data-testid="no-centers">
          {{ 'admin.staff.noCenters' | transloco }}
        </p>
      }
      <ul class="flex flex-wrap gap-2">
        @for (c of options(); track c.id) {
          <li>
            <label
              class="flex items-center gap-2 rounded-md border border-ink-200 bg-surface px-3 py-1.5 text-sm hover:bg-forest-50 has-checked:border-forest-300 has-checked:bg-forest-50"
              [class.text-ink-400]="c.kept"
            >
              <input
                type="checkbox"
                class="size-4 accent-forest-700"
                data-testid="center-option"
                [value]="c.id"
                [checked]="value().includes(c.id)"
                [disabled]="disabled() || (c.kept && !value().includes(c.id))"
                (change)="toggle(c.id, $event)"
              />
              <span>{{ name(c) }}</span>
              @if (c.kept) {
                <span class="text-xs">({{ 'admin.status.inactive' | transloco }})</span>
              }
            </label>
          </li>
        }
      </ul>
      @if (error(); as message) {
        <p class="text-sm text-danger-700" role="alert" data-testid="centers-error">
          {{ message }}
        </p>
      }
    </fieldset>
  `,
})
export class StaffCenters {
  private readonly language = inject(LanguageService);

  /** All centers of the org. */
  readonly centers = input<readonly Center[]>([]);
  /** Chosen center ids. */
  readonly value = input<readonly string[]>([]);
  /** Current assignments, shown even when inactive so they can be removed. */
  readonly assigned = input<readonly string[]>([]);
  readonly disabled = input(false);
  readonly error = input<string | null>(null);
  readonly valueChange = output<string[]>();

  protected readonly options = computed<Option[]>(() => {
    const assigned = new Set(this.assigned());
    return this.centers()
      .filter((c) => c.active || assigned.has(c.id))
      .map((c) => ({ id: c.id, nameAr: c.nameAr, nameEn: c.nameEn, kept: !c.active }));
  });

  protected name(item: { nameAr: string; nameEn: string }): string {
    return localName(item, this.language.language());
  }

  protected toggle(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const rest = this.value().filter((x) => x !== id);
    this.valueChange.emit(checked ? [...rest, id] : rest);
  }
}
