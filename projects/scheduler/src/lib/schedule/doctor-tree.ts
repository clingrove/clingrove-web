import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { localName } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { ScheduleStore } from './schedule.store';
import { specialtyColor } from './specialty-colors';

let nextId = 0;

const ROW =
  'flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-ink-50 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-forest-700';
const BOX = 'size-4 shrink-0 accent-forest-700 focus-visible:outline-none';

/**
 * Whose columns the calendar shows, as one list: every specialty with its doctors under it. The
 * same two choices as the two list boxes of the toolbar, with the store's rules: a specialty
 * takes its doctors away, and they come back ticked. Each specialty has the color of its columns
 * beside its name.
 */
@Component({
  selector: 'clg-doctor-tree',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-h-0 flex-col gap-1.5',
    role: 'group',
    '[attr.aria-labelledby]': 'titleId',
    'data-testid': 'doctor-tree',
  },
  template: `
    <div class="flex items-center justify-between gap-2 ps-1">
      <p class="text-xs font-semibold tracking-[0.2em] text-ink-600 uppercase" [id]="titleId">
        {{ 'scheduler.schedule.panel.title' | transloco }}
      </p>
      <label class="${ROW} -my-2 text-ink-700 hover:bg-ink-100">
        <input
          type="checkbox"
          class="${BOX}"
          data-testid="tree-all"
          [checked]="all()"
          [indeterminate]="!all() && ticked() > 0"
          [disabled]="store.moving()"
          (change)="toggleAll($event)"
        />
        <span>{{ 'scheduler.schedule.panel.all' | transloco }}</span>
      </label>
    </div>
    <ul
      class="flex min-h-0 flex-col gap-0.5 overflow-y-auto rounded-lg border border-ink-200 bg-surface p-1.5 shadow-xs"
    >
      @for (group of groups(); track group.id) {
        <li>
          <label class="${ROW} font-semibold text-ink-900">
            <input
              type="checkbox"
              class="${BOX}"
              data-testid="tree-specialty"
              [attr.data-specialty]="group.id"
              [checked]="group.ticked === group.doctors.length"
              [indeterminate]="group.ticked > 0 && group.ticked < group.doctors.length"
              [disabled]="store.moving()"
              (change)="toggleSpecialty(group, $event)"
            />
            <span class="size-3 shrink-0 rounded-sm" aria-hidden="true" [class]="group.mark"></span>
            <span class="min-w-0 flex-1 truncate">{{ group.name }}</span>
            <span class="text-xs font-normal text-ink-600">
              {{
                'common.multiSelect.count'
                  | transloco: { selected: group.ticked, total: group.doctors.length }
              }}
            </span>
          </label>
          @if (group.open) {
            <ul class="flex flex-col gap-0.5 ps-6" [attr.aria-label]="group.name">
              @for (doctor of group.doctors; track doctor.id) {
                <li>
                  <label class="${ROW} text-ink-800">
                    <input
                      type="checkbox"
                      class="${BOX}"
                      data-testid="tree-doctor"
                      [attr.data-doctor]="doctor.id"
                      [checked]="doctor.ticked"
                      [disabled]="store.moving()"
                      (change)="toggleDoctor(doctor.id, $event)"
                    />
                    <span class="min-w-0 truncate">{{ doctor.name }}</span>
                  </label>
                </li>
              }
            </ul>
          }
        </li>
      }
    </ul>
  `,
})
export class DoctorTree {
  protected readonly store = inject(ScheduleStore);
  private readonly language = inject(LanguageService);
  protected readonly titleId = `clg-doctor-tree-${nextId++}`;

  protected readonly groups = computed(() => {
    const language = this.language.language();
    const open = new Set(this.store.selectedSpecialtyIds());
    const ticked = new Set(this.store.selectedDoctorIds());
    return (this.store.specialties() ?? []).map(({ specialty, index, doctors }) => {
      const rows = doctors.map((doctor) => ({
        id: doctor.id,
        name: localName(doctor, language),
        ticked: open.has(specialty.id) && ticked.has(doctor.id),
      }));
      return {
        id: specialty.id,
        name: localName(specialty, language),
        mark: specialtyColor(index).mark,
        /** Its doctors are listed: the specialty is selected, even with no doctor ticked. */
        open: open.has(specialty.id),
        ticked: rows.filter((row) => row.ticked).length,
        doctors: rows,
      };
    });
  });
  private readonly total = computed(() =>
    this.groups().reduce((sum, group) => sum + group.doctors.length, 0),
  );
  protected readonly ticked = computed(() =>
    this.groups().reduce((sum, group) => sum + group.ticked, 0),
  );
  protected readonly all = computed(() => this.ticked() === this.total());

  protected toggleAll(event: Event): void {
    if (checked(event)) {
      this.store.setSpecialties(this.groups().map((group) => group.id));
      this.store.setDoctors(this.groups().flatMap((group) => group.doctors.map(({ id }) => id)));
    } else {
      this.store.setSpecialties([]);
    }
  }

  protected toggleSpecialty(
    group: { id: string; open: boolean; doctors: readonly { id: string }[] },
    event: Event,
  ): void {
    const selected = this.store.selectedSpecialtyIds();
    if (!checked(event)) {
      this.store.setSpecialties(selected.filter((id) => id !== group.id));
    } else if (group.open) {
      // Selected with some or none of its doctors: tick them all.
      this.store.setDoctors([
        ...this.store.selectedDoctorIds(),
        ...group.doctors.map(({ id }) => id),
      ]);
    } else {
      this.store.setSpecialties([...selected, group.id]);
    }
  }

  protected toggleDoctor(doctorId: string, event: Event): void {
    const selected = this.store.selectedDoctorIds();
    this.store.setDoctors(
      checked(event) ? [...selected, doctorId] : selected.filter((id) => id !== doctorId),
    );
  }
}

function checked(event: Event): boolean {
  return (event.target as HTMLInputElement).checked;
}
