import { ChangeDetectionStrategy, Component, Injector, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBadge,
  ClgButton,
  ClgCheckChip,
  ClgDialogService,
  ClgMultiSelect,
  ClgMultiSelectGroup,
  ClgSelect,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { RebookingAppointment } from '../data/scheduler.models';
import { openFindAppointment } from './find-appointment-dialog';
import { RebookingDialog } from './rebooking-dialog';
import { RebookingStore } from './rebooking.store';
import { ScheduleAccess } from './schedule-access';
import { GROUP_BY } from './schedule-preferences';
import { SCHEDULE_VIEWS, rangeTitle } from './schedule-range';
import { ScheduleStore } from './schedule.store';

/** What the schedule shows: center, specialties, doctors, grouping, view and dates. */
@Component({
  selector: 'clg-schedule-toolbar',
  imports: [
    ClgBadge,
    ClgButton,
    ClgCheckChip,
    ClgMultiSelect,
    ClgSelect,
    FormsModule,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @if (access.findsAppointments() || access.managesAbsences()) {
      <div class="flex min-h-9 flex-wrap items-center justify-end gap-3">
        @if (rebooking(); as shown) {
          @let count = 'scheduler.schedule.rebooking.count' | transloco: { count: shown.count };
          @if (shown.appointments?.length) {
            <button
              clgButton
              type="button"
              aria-haspopup="dialog"
              data-testid="rebooking-list"
              (click)="listRebooking(shown.appointments!)"
            >
              {{ count }}
            </button>
          } @else {
            <clg-badge
              data-testid="rebooking-count"
              [tone]="shown.count > 0 ? 'warning' : 'neutral'"
            >
              {{ count }}
            </clg-badge>
          }
        }
        @if (access.findsAppointments()) {
          <button
            clgButton
            type="button"
            aria-haspopup="dialog"
            data-testid="find-appointment"
            (click)="find()"
          >
            {{ 'scheduler.schedule.find.action' | transloco }}
          </button>
        }
      </div>
    }
    @if (access.picksCenter(centers().length)) {
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <clg-select
          labelKey="scheduler.configuration.centerPicker"
          data-testid="center-picker"
          [placeholderKey]="store.centerId() ? undefined : 'common.choose'"
          [options]="centers()"
          [ngModel]="store.centerId()"
          (ngModelChange)="store.setCenter($event)"
        />
        @if (store.centerId() && access.choosesDoctors()) {
          <clg-multi-select
            labelKey="scheduler.schedule.specialties.label"
            allKey="scheduler.schedule.specialties.all"
            data-testid="specialty-list"
            [groups]="specialties()"
            [value]="store.selectedSpecialtyIds()"
            (valueChange)="store.setSpecialties($event)"
          />
          <clg-multi-select
            labelKey="scheduler.schedule.doctors.label"
            allKey="scheduler.schedule.doctors.all"
            data-testid="doctor-list"
            [groups]="doctors()"
            [value]="store.selectedDoctorIds()"
            (valueChange)="store.setDoctors($event)"
          />
          <clg-select
            labelKey="scheduler.schedule.groupBy.label"
            data-testid="group-by"
            [options]="groupings"
            [ngModel]="store.groupBy()"
            (ngModelChange)="store.setGroupBy($event)"
          />
        }
      </div>
    }
    @if (store.centerId()) {
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <button
            clgButton
            type="button"
            data-testid="previous"
            [attr.aria-label]="'scheduler.schedule.previous.' + store.view() | transloco"
            (click)="store.move(-1)"
          >
            <svg
              class="size-5 rtl:-scale-x-100"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path d="m12.5 5-5 5 5 5" />
            </svg>
          </button>
          <button clgButton type="button" data-testid="today" (click)="store.goToToday()">
            {{ 'scheduler.schedule.today' | transloco }}
          </button>
          <button
            clgButton
            type="button"
            data-testid="next"
            [attr.aria-label]="'scheduler.schedule.next.' + store.view() | transloco"
            (click)="store.move(1)"
          >
            <svg
              class="size-5 rtl:-scale-x-100"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path d="m7.5 5 5 5-5 5" />
            </svg>
          </button>
          <h3 class="ms-2 text-lg" aria-live="polite" data-testid="date-title">{{ title() }}</h3>
        </div>
        <div
          class="flex flex-wrap gap-2"
          role="radiogroup"
          data-testid="view"
          [attr.aria-label]="'scheduler.schedule.view.label' | transloco"
        >
          @for (view of views; track view) {
            <label clgCheckChip>
              <input
                type="radio"
                name="clg-schedule-view"
                [value]="view"
                [checked]="store.view() === view"
                (change)="store.setView(view)"
              />
              <span>{{ 'scheduler.schedule.view.' + view | transloco }}</span>
            </label>
          }
        </div>
      </div>
    }
  `,
})
export class ScheduleToolbar {
  protected readonly store = inject(ScheduleStore);
  protected readonly access = inject(ScheduleAccess);
  private readonly language = inject(LanguageService);
  private readonly dialogs = inject(ClgDialogService);
  private readonly injector = inject(Injector);

  /** With the list for whoever may see names; for an org admin the count only. */
  protected readonly rebooking = inject(RebookingStore).rebooking;
  protected readonly views = SCHEDULE_VIEWS;
  protected readonly groupings = GROUP_BY.map((value) => ({
    value,
    labelKey: `scheduler.schedule.groupBy.${value}`,
  }));
  protected readonly centers = computed(() =>
    (this.store.centers() ?? []).map((center) => this.option(center)),
  );
  protected readonly specialties = computed<ClgMultiSelectGroup[]>(() => [
    { options: (this.store.specialties() ?? []).map(({ specialty }) => this.option(specialty)) },
  ]);
  protected readonly doctors = computed<ClgMultiSelectGroup[]>(() =>
    this.store.listedDoctors().map(({ specialty, doctors }) => ({
      label: localName(specialty, this.language.language()),
      options: doctors.map((doctor) => this.option(doctor)),
    })),
  );
  protected readonly title = computed(() =>
    rangeTitle(this.store.view(), this.store.range(), this.language.language()),
  );

  protected find(): void {
    openFindAppointment(this.dialogs, this.injector, {
      centers: this.store.centers() ?? [],
    }).closed.subscribe((appointment) => {
      if (appointment) {
        this.store.openAppointment(appointment);
      }
    });
  }

  protected listRebooking(appointments: readonly RebookingAppointment[]): void {
    this.dialogs
      .open<RebookingAppointment>(RebookingDialog, { data: appointments })
      .closed.subscribe((appointment) => {
        if (appointment) {
          this.store.openAppointment(appointment);
        }
      });
  }

  private option(item: { id: string; nameAr: string; nameEn: string }) {
    return { value: item.id, label: localName(item, this.language.language()) };
  }
}
