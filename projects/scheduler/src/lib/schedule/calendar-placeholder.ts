import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { localName } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { dateLabel } from '../configuration/closed-dates';
import { ScheduleStore } from './schedule.store';

/** Stands where the calendar will be: its column groups as text. */
@Component({
  selector: 'clg-calendar-placeholder',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      class="flex flex-col gap-4 rounded-lg border border-dashed border-ink-300 bg-surface p-4"
      data-testid="calendar-placeholder"
    >
      <p class="text-sm text-ink-600">{{ 'scheduler.schedule.placeholder' | transloco }}</p>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        @for (group of groups(); track group.id) {
          <section class="rounded-md border border-ink-200 p-3" data-testid="column-group">
            <h4 class="font-semibold text-ink-900" data-testid="column-group-title">
              {{ group.title }}
            </h4>
            <ul class="mt-1 text-sm text-ink-700">
              @for (column of group.columns; track column.id) {
                <li data-testid="column" [attr.data-id]="column.id">{{ column.label }}</li>
              }
            </ul>
          </section>
        }
      </div>
    </div>
  `,
})
export class CalendarPlaceholder {
  private readonly store = inject(ScheduleStore);
  private readonly language = inject(LanguageService);

  protected readonly groups = computed(() => {
    const language = this.language.language();
    const name = (item: { nameAr: string; nameEn: string }) => localName(item, language);
    return this.store.columnGroups().map((group) => ({
      id: group.id,
      title:
        group.by === 'day'
          ? dateLabel(group.date, language)
          : name(group.by === 'doctor' ? group.doctor : group.specialty),
      columns:
        group.by === 'doctor'
          ? group.dates.map((date) => ({ id: date, label: dateLabel(date, language) }))
          : group.doctors.map((doctor) => ({ id: doctor.id, label: name(doctor) })),
    }));
  });
}
