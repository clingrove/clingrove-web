import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { TODAY } from '../configuration/closed-dates';
import { toTime } from '../data/schedule-time';
import { AbsenceMenu } from './absence-menu';
import { ABSENT_STRIPES, AbsentBadge } from './absent-badge';
import { buildDayGrid } from './day-grid';
import { REBOOKING_EDGE, RebookingBadge } from './rebooking-badge';
import { ScheduleAccess } from './schedule-access';
import { ScheduleGrid } from './schedule-grid';
import { ScheduleStore } from './schedule.store';
import { specialtyColor } from './specialty-colors';

/** Height of one minute: the shortest slot, 10 minutes, has room for one line of small text. */
const REM_PER_MINUTE = 0.125;

/**
 * One day, a column per doctor on a shared time axis. Only absences are changed here. A table for screen readers: one
 * row whose cells hold a list of the doctor's day, named by the column headers.
 */
@Component({
  selector: 'clg-day-view',
  imports: [AbsenceMenu, AbsentBadge, RebookingBadge, ScheduleGrid, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col' },
  template: `
    @if (grid(); as grid) {
      @let freeText = 'scheduler.schedule.dayView.free' | transloco;
      @let busyText = 'scheduler.schedule.dayView.status.BOOKED' | transloco;
      <clg-schedule-grid
        #frame
        data-testid="day-view"
        axisRem="4"
        [label]="'scheduler.schedule.dayView.label' | transloco"
        [corner]="'scheduler.schedule.dayView.time' | transloco"
        [headings]="grid.headings"
        [columns]="grid.columns"
        [showSpecialty]="store.groupBy() !== 'specialty'"
        [details]="details"
      >
        <div class="contents" role="row">
          <div
            class="sticky start-0 z-10 border-e border-ink-200 bg-ink-50"
            role="cell"
            data-testid="time-axis"
            [style.height.rem]="rem(grid.axis.end - grid.axis.start)"
          >
            @for (tick of grid.axis.ticks; track tick.minute) {
              <span
                class="absolute inset-x-0 border-t border-ink-200 px-2 text-xs leading-4 text-ink-600 tabular-nums"
                data-testid="tick"
                [style.top.rem]="rem(tick.minute - grid.axis.start)"
                >{{ tick.label }}</span
              >
            }
          </div>
          @for (column of grid.columns; track column.id; let i = $index) {
            <div
              class="relative z-0 min-w-0 border-e border-ink-200"
              role="cell"
              data-testid="day-column"
              [attr.data-id]="column.id"
            >
              <ul [attr.aria-labelledby]="frame.labelledBy(i)">
                @for (block of column.blocks; track block.id) {
                  @let found =
                    block.kind === 'appointment' && block.appointmentId === store.foundId();
                  <li
                    class="absolute inset-x-0"
                    [attr.data-testid]="block.kind"
                    [class.z-10]="block.kind === 'appointment' || block.kind === 'busy'"
                    [attr.tabindex]="found ? -1 : null"
                    [attr.aria-current]="found ? 'true' : null"
                    [style.top.rem]="rem(block.start - grid.axis.start)"
                    [style.height.rem]="rem(block.end - block.start)"
                  >
                    @switch (block.kind) {
                      @case ('grey') {
                        <div
                          class="h-full overflow-hidden bg-ink-100 px-2 text-xs leading-5 text-ink-700"
                          [class]="block.reason === 'ABSENT' ? absentStripes : ''"
                          [attr.data-reason]="block.reason"
                          [style.padding-top.rem]="rem(block.labelStart - block.start)"
                        >
                          {{ 'scheduler.schedule.dayView.grey.' + block.reason | transloco }}
                        </div>
                      }
                      @case ('free') {
                        <div
                          class="flex h-full gap-2 overflow-hidden border-s-3 border-b border-s-leaf border-b-ink-200 px-2 text-xs leading-4 whitespace-nowrap text-ink-600"
                        >
                          <span class="font-bold text-grove-700">{{ freeText }}&ngsp;</span>
                          <span class="tabular-nums">{{ block.time }}</span>
                        </div>
                      }
                      @case ('busy') {
                        <div class="h-full px-1 pb-px">
                          <div
                            class="flex h-full gap-2 overflow-hidden rounded-sm border border-s-4 bg-surface px-1.5 text-xs leading-4 whitespace-nowrap text-ink-900"
                            [class]="color(column.specialtyIndex).border"
                          >
                            <span class="tabular-nums">{{ block.time }}&ngsp;</span>
                            <span class="font-semibold">{{ busyText }}</span>
                          </div>
                        </div>
                      }
                      @case ('appointment') {
                        @let status =
                          'scheduler.schedule.dayView.status.' + block.status | transloco;
                        @let flagged = block.needsRebooking;
                        @let label =
                          'scheduler.schedule.dayView.card'
                            | transloco
                              : {
                                  patient: block.patient,
                                  time: block.time,
                                  doctor: column.doctor,
                                  status: flagged
                                    ? ('scheduler.schedule.rebooking.status'
                                      | transloco: { status })
                                    : status,
                                };
                        @let minutes = block.end - block.start;
                        <div class="h-full px-1 pb-px" [attr.title]="label">
                          <span class="sr-only" data-testid="card-label">{{ label }}</span>
                          <div
                            class="h-full overflow-hidden rounded-sm border border-s-4 px-1.5 text-xs leading-4"
                            [class.pt-0.5]="minutes >= 20 && minutes < 30"
                            [class.pt-1]="minutes >= 30"
                            aria-hidden="true"
                            data-testid="card"
                            [class.ring-2]="found"
                            [class.ring-inset]="found"
                            [class.ring-forest-700]="found"
                            [class]="
                              color(column.specialtyIndex).heading +
                              ' ' +
                              color(column.specialtyIndex).border +
                              (flagged && !found ? ' ' + rebookingEdge : '')
                            "
                          >
                            <!-- 16px a line: one line below 20 minutes, two below 30. -->
                            @if (minutes < 30) {
                              <div class="flex gap-1.5 whitespace-nowrap">
                                <span class="min-w-0 flex-1 truncate font-bold text-ink-900">{{
                                  block.patient
                                }}</span>
                                <!-- One line has no room for the end, or for any time beside the badge: the label has it. -->
                                @if (minutes >= 20) {
                                  <span class="tabular-nums">{{ block.time }}</span>
                                } @else if (!flagged) {
                                  <span class="tabular-nums">{{ startTime(block.start) }}</span>
                                }
                                @if (minutes < 20) {
                                  @if (flagged) {
                                    <clg-rebooking-badge data-testid="rebooking-badge" />
                                  } @else {
                                    <span>{{ status }}</span>
                                  }
                                }
                              </div>
                              @if (minutes >= 20) {
                                <div class="flex gap-1.5 whitespace-nowrap">
                                  <span class="min-w-0 flex-1 truncate text-ink-600">{{
                                    column.doctor
                                  }}</span>
                                  @if (flagged) {
                                    <clg-rebooking-badge data-testid="rebooking-badge" />
                                  } @else {
                                    <span>{{ status }}</span>
                                  }
                                </div>
                              }
                            } @else if (flagged) {
                              <div class="flex gap-1.5 whitespace-nowrap">
                                <span class="min-w-0 flex-1 truncate font-bold text-ink-900">{{
                                  block.patient
                                }}</span>
                                <span class="tabular-nums">{{ block.time }}</span>
                              </div>
                              <div class="truncate text-ink-600">{{ column.doctor }}</div>
                              <!-- Not over the ring of a found card. -->
                              <clg-rebooking-badge [strip]="!found" data-testid="rebooking-badge" />
                            } @else {
                              <div class="truncate font-bold text-ink-900">{{ block.patient }}</div>
                              <div class="flex justify-between gap-1.5 whitespace-nowrap">
                                <span class="tabular-nums">{{ block.time }}</span>
                                <span>{{ status }}</span>
                              </div>
                              <div class="truncate text-ink-600">{{ column.doctor }}</div>
                            }
                          </div>
                        </div>
                      }
                    }
                  </li>
                }
              </ul>
            </div>
          }
        </div>
      </clg-schedule-grid>

      <ng-template #details let-column>
        @if (column.absence && changeable()) {
          <clg-absence-menu
            class="absolute end-0 top-0"
            [doctorId]="column.id"
            [doctor]="column.doctor"
            [action]="column.absence"
            [affected]="column.affected"
          />
        }
        <span class="flex flex-wrap gap-x-2 tabular-nums" data-testid="doctor-hours">
          @for (hours of column.hours; track hours) {
            <span>{{ hours }}</span>
          } @empty {
            @if (column.state === 'ABSENT') {
              <clg-absent-badge />
            } @else {
              <span>{{ 'scheduler.schedule.dayView.grey.' + column.state | transloco }}</span>
            }
          }
        </span>
        @if (!column.inactive) {
          <span data-testid="doctor-slot">{{
            'scheduler.schedule.dayView.slot' | transloco: { minutes: column.slotMinutes }
          }}</span>
        }
      </ng-template>
    }
  `,
})
export class DayView {
  protected readonly store = inject(ScheduleStore);
  private readonly language = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly access = inject(ScheduleAccess);
  private readonly today = inject(TODAY);

  /** Absences are for whoever manages them, today or later. */
  protected readonly changeable = computed(
    () => this.access.managesAbsences() && this.store.date() >= this.today(),
  );
  protected readonly grid = computed(() => {
    const schedule = this.store.schedule();
    return schedule && buildDayGrid(schedule, this.store.columnGroups(), this.language.language());
  });

  protected readonly color = specialtyColor;
  protected readonly startTime = toTime;
  protected readonly absentStripes = ABSENT_STRIPES;
  protected readonly rebookingEdge = REBOOKING_EDGE;

  constructor() {
    // Opened from the week or the month: the pressed cell is gone, so the focus goes to the day.
    afterRenderEffect(() => {
      if (this.store.dayOpened() && this.grid()) {
        this.host.nativeElement
          .querySelector<HTMLElement>('[data-testid="schedule-grid"]')
          ?.focus({ preventScroll: true });
        this.store.dayFocused();
      }
    });
    // An appointment from the search: once its day is on the page, go to it.
    afterRenderEffect(() => {
      if (this.store.arrivingId() && this.grid()) {
        const item = this.host.nativeElement.querySelector<HTMLElement>('li[aria-current]');
        item?.scrollIntoView({ block: 'center', inline: 'center' });
        item?.focus({ preventScroll: true });
        this.store.arrived();
      }
    });
  }

  protected rem(minutes: number): number {
    return minutes * REM_PER_MINUTE;
  }
}
