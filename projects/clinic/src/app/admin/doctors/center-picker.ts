import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { Center, DoctorRef } from '../admin.models';
import { localName } from '../format';

/**
 * Centers a doctor of `specialtyId` may be assigned to (R-2, R-9): active centers that offer
 * that specialty. No specialty → none.
 */
export function selectableCenters(
  centers: readonly Center[],
  specialtyId: string | null | undefined,
): Center[] {
  if (!specialtyId) {
    return [];
  }
  return centers.filter((c) => c.active && c.specialties.some((s) => s.id === specialtyId));
}

interface PickerOption {
  id: string;
  nameAr: string;
  nameEn: string;
  /** Already assigned but no longer selectable (inactive, or the specialty left): only removable. */
  kept: boolean;
}

/** Checkbox list of the centers a doctor can work at; `assigned` ones that left stay removable. */
@Component({
  selector: 'app-center-picker',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="flex flex-col gap-2">
      <legend class="mb-1 text-sm font-medium text-ink-700">
        {{ 'admin.doctors.fields.centers' | transloco }}
      </legend>
      @if (options().length === 0) {
        <p class="text-sm text-ink-600" data-testid="no-centers">
          {{
            (specialtyId() ? 'admin.doctors.noCenters' : 'admin.doctors.chooseSpecialtyFirst')
              | transloco
          }}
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
                <span class="text-xs">({{ 'admin.doctors.notSelectable' | transloco }})</span>
              }
            </label>
          </li>
        }
      </ul>
    </fieldset>
  `,
})
export class CenterPicker {
  private readonly language = inject(LanguageService);

  readonly centers = input<readonly Center[]>([]);
  readonly specialtyId = input<string | null>(null);
  /** Chosen center ids. */
  readonly value = input<readonly string[]>([]);
  /** Current assignments, shown even when no longer selectable so they can be removed. */
  readonly assigned = input<readonly DoctorRef[]>([]);
  readonly disabled = input(false);
  readonly valueChange = output<string[]>();

  protected readonly options = computed<PickerOption[]>(() => {
    const selectable = selectableCenters(this.centers(), this.specialtyId());
    const ids = new Set(selectable.map((c) => c.id));
    const kept = this.assigned().filter((c) => !ids.has(c.id));
    return [
      ...selectable.map((c) => ({ id: c.id, nameAr: c.nameAr, nameEn: c.nameEn, kept: false })),
      ...kept.map((c) => ({ id: c.id, nameAr: c.nameAr, nameEn: c.nameEn, kept: true })),
    ];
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
