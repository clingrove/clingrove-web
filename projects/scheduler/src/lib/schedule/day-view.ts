import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  signal,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { NOW_TIME, TODAY, dateLabel } from '../configuration/closed-dates';
import { toMinutes, toTime } from '../data/schedule-time';
import { AbsenceMenu } from './absence-menu';
import { AbsentBadge, greyLook } from './absent-badge';
import { AppointmentMove, moveStarts, withoutAppointment } from './appointment-move';
import { AppointmentOpener } from './appointment-opener';
import { Booking } from './booking';
import { buildDayGrid } from './day-grid';
import { REBOOKING_CARD, RebookingBadge } from './rebooking-badge';
import { ScheduleAccess } from './schedule-access';
import { ScheduleGrid } from './schedule-grid';
import { ScheduleStore } from './schedule.store';
import { specialtyColor } from './specialty-colors';
import { StatusPill } from './status-pill';

/** Height of one minute: the shortest slot, 10 minutes, has room for one line of small text. */
const REM_PER_MINUTE = 0.125;

/**
 * One day, a column per doctor on a shared time axis. Absences are changed here, for the desk a
 * free slot is a button that books it, and a card opens the details of its appointment. While an
 * appointment is being moved, only the starts it can go to are buttons. A table for screen readers: one row whose cells hold a list
 * of the doctor's day, named by the column headers.
 */
@Component({
  selector: 'clg-day-view',
  imports: [
    AbsenceMenu,
    AbsentBadge,
    NgTemplateOutlet,
    RebookingBadge,
    ScheduleGrid,
    StatusPill,
    TranslocoPipe,
  ],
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
            @if (nowTop(grid.axis); as top) {
              <!-- Where the day is now: a mark here, and a line across every column. -->
              <span
                class="pointer-events-none absolute end-0 z-10 size-2 translate-x-1/2 -translate-y-1/2 rounded-full bg-forest-700 rtl:-translate-x-1/2"
                aria-hidden="true"
                data-testid="now-mark"
                [style.top.rem]="top.rem"
              ></span>
            }
          </div>
          @for (column of grid.columns; track column.id; let i = $index) {
            <div
              class="relative z-0 min-w-0 border-e border-ink-200"
              role="cell"
              data-testid="day-column"
              [class]="column.groupEnd ? 'border-e-2 border-e-ink-400' : ''"
              [attr.data-id]="column.id"
            >
              @if (nowTop(grid.axis); as top) {
                <div
                  class="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-forest-700"
                  aria-hidden="true"
                  data-testid="now-line"
                  [style.top.rem]="top.rem"
                ></div>
              }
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
                        <!--
                          The day is one white sheet: a time without work has no fill, only its
                          reason in quiet text over the same lines as the free slots. Absent keeps
                          its stripes.
                        -->
                        <div
                          class="h-full overflow-hidden px-2 text-xs leading-5"
                          [class]="
                            block.reason === 'ABSENT'
                              ? greyLook(block.reason) + ' text-ink-700'
                              : 'text-ink-600'
                          "
                          [attr.data-reason]="block.reason"
                          [style]="
                            block.reason === 'ABSENT'
                              ? null
                              : slotLines(block.start, column.slotMinutes)
                          "
                          [style.padding-top.rem]="rem(block.labelStart - block.start)"
                        >
                          {{ 'scheduler.schedule.dayView.grey.' + block.reason | transloco }}
                        </div>
                      }
                      @case ('free') {
                        <!-- An open place is empty: its words show under the pointer. -->
                        @let targets = moveTargets();
                        <!-- The place of the appointment that is being moved: free for it alone. -->
                        @let own = isOwn(column.id, block.start, block.end);
                        @let line = block.end % 60 === 0 ? 'border-ink-200' : 'border-ink-100';
                        @if (
                          access.booksSlot(store.date(), block.end, now()) &&
                          (!targets || targets.get(column.id)?.has(block.start))
                        ) {
                          <!--
                            For the desk it books the slot; a slot that is over stays plain. In
                            move mode it is where the appointment can start, and nothing else is.
                          -->
                          <button
                            type="button"
                            class="group/free flex size-full cursor-pointer gap-1.5 overflow-hidden border-b px-2 text-start text-xs leading-4 whitespace-nowrap text-ink-700 transition-colors hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 motion-reduce:transition-none"
                            aria-haspopup="dialog"
                            [attr.data-testid]="targets ? 'move-slot' : 'book-slot'"
                            [attr.data-slot-start]="startTime(block.start)"
                            [attr.data-own]="own ? '' : null"
                            [class]="
                              line + (own ? ' bg-amber-50' : targets ? ' bg-forest-50/60' : '')
                            "
                            [attr.aria-label]="
                              (targets
                                ? 'scheduler.schedule.move.slot'
                                : 'scheduler.schedule.book.slot'
                              )
                                | transloco
                                  : {
                                      doctor: column.doctor,
                                      date: dateText(),
                                      time: targets ? startTime(block.start) : block.time,
                                    }
                            "
                            (click)="
                              targets
                                ? move.choose(column.id, startTime(block.start))
                                : booking.bookSlot(column.id, startTime(block.start))
                            "
                          >
                            <ng-container [ngTemplateOutlet]="freeWords" />
                          </button>
                        } @else {
                          <div
                            class="group/free flex h-full gap-1.5 overflow-hidden border-b px-2 text-xs leading-4 whitespace-nowrap text-ink-700 transition-colors hover:bg-ink-50 motion-reduce:transition-none"
                            [attr.data-own]="own ? '' : null"
                            [class]="line + (own ? ' bg-amber-50' : '')"
                          >
                            <ng-container [ngTemplateOutlet]="freeWords" />
                          </div>
                        }
                        <ng-template #freeWords>
                          <span
                            class="font-semibold opacity-0 group-hover/free:opacity-100 group-focus-visible/free:opacity-100"
                            >{{ freeText }}&ngsp;</span
                          >
                          <span
                            class="tabular-nums opacity-0 group-hover/free:opacity-100 group-focus-visible/free:opacity-100"
                            >{{ block.time }}</span
                          >
                        </ng-template>
                      }
                      @case ('busy') {
                        <div class="h-full px-1.5 py-0.5">
                          <div
                            class="flex h-full gap-2 overflow-hidden px-2 text-xs leading-4 whitespace-nowrap shadow-xs"
                            [class]="color(column.specialtyIndex).chip"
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
                        @if (access.opensAppointments() && !store.moving()) {
                          <!-- The whole card opens the details; its name is the label. -->
                          <button
                            type="button"
                            class="block size-full cursor-pointer px-1.5 py-0.5 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700"
                            aria-haspopup="dialog"
                            data-testid="open-appointment"
                            [attr.data-appointment-id]="block.appointmentId"
                            [attr.title]="label"
                            (click)="opener.open(block.appointmentId)"
                          >
                            <span class="sr-only" data-testid="card-label">{{ label }}</span>
                            <ng-container [ngTemplateOutlet]="card" />
                          </button>
                        } @else {
                          <div class="h-full px-1.5 py-0.5" [attr.title]="label">
                            <span class="sr-only" data-testid="card-label">{{ label }}</span>
                            <ng-container [ngTemplateOutlet]="card" />
                          </div>
                        }
                        <ng-template #card>
                          <div
                            class="h-full overflow-hidden px-2 text-xs leading-4 shadow-xs"
                            [class.pt-0.5]="minutes >= 20 && minutes < 30"
                            [class.pt-1]="minutes >= 30"
                            aria-hidden="true"
                            data-testid="card"
                            [class.ring-2]="found"
                            [class.ring-inset]="found"
                            [class.ring-forest-700]="found"
                            [class.shadow-lg]="found"
                            [class]="flagged ? rebookingCard : color(column.specialtyIndex).chip"
                          >
                            <!--
                              16px a line: one line below 20 minutes, two from there. The column is
                              the doctor, so the card does not repeat the name; the label has it.
                              "Booked" is the usual status and is not written either.
                            -->
                            <div class="flex gap-1.5 whitespace-nowrap">
                              <span class="min-w-0 flex-1 truncate font-bold">{{
                                block.patient
                              }}</span>
                              @if (minutes < 20) {
                                <!-- One line has no room for the end of the time, or for any time beside a badge. -->
                                @if (flagged) {
                                  <clg-rebooking-badge data-testid="rebooking-badge" />
                                } @else {
                                  <span class="tabular-nums">{{ startTime(block.start) }}</span>
                                  <ng-container [ngTemplateOutlet]="pill" />
                                }
                              } @else if (flagged && minutes >= 30) {
                                <span class="tabular-nums">{{ block.time }}</span>
                              }
                            </div>
                            @if (minutes >= 20) {
                              @if (flagged && minutes >= 30) {
                                <!-- Not over the ring of a found card. -->
                                <clg-rebooking-badge
                                  [strip]="!found"
                                  data-testid="rebooking-badge"
                                />
                              } @else {
                                <div class="flex justify-between gap-1.5 whitespace-nowrap">
                                  <span class="tabular-nums">{{ block.time }}</span>
                                  @if (flagged) {
                                    <clg-rebooking-badge data-testid="rebooking-badge" />
                                  } @else {
                                    <ng-container [ngTemplateOutlet]="pill" />
                                  }
                                </div>
                              }
                            }
                            <ng-template #pill>
                              @if (block.status !== 'BOOKED') {
                                <clg-status-pill
                                  data-testid="status"
                                  [class]="color(column.specialtyIndex).pill"
                                  [status]="block.status"
                                  >{{ status }}</clg-status-pill
                                >
                              }
                            </ng-template>
                          </div>
                        </ng-template>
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

  protected readonly access = inject(ScheduleAccess);
  protected readonly booking = inject(Booking);
  protected readonly opener = inject(AppointmentOpener);
  protected readonly move = inject(AppointmentMove);
  private readonly today = inject(TODAY);
  private readonly nowTime = inject(NOW_TIME);
  /** Minutes of the day now, read again every minute. */
  protected readonly now = signal(toMinutes(this.nowTime()));
  /** The view has gone to the current time once; a refresh or a filter does not go there again. */
  private wentToNow = false;

  /** Absences are for whoever manages them, today or later, and not in the middle of a move. */
  protected readonly changeable = computed(
    () =>
      this.access.managesAbsences() && this.store.date() >= this.today() && !this.store.moving(),
  );
  /** The appointment that is being moved is not drawn: its slots are free for it. */
  private readonly schedule = computed(() => {
    const schedule = this.store.schedule();
    const moving = this.move.moving();
    return schedule && moving ? withoutAppointment(schedule, moving.details.id) : schedule;
  });
  protected readonly grid = computed(() => {
    const schedule = this.schedule();
    return schedule && buildDayGrid(schedule, this.store.columnGroups(), this.language.language());
  });
  /** In move mode: per doctor, the starts the appointment can go to; else null. */
  protected readonly moveTargets = computed(() => {
    const schedule = this.store.schedule();
    const moving = this.move.moving();
    return schedule && moving ? moveStarts(schedule, moving) : null;
  });
  /** Where the appointment that is being moved is now, when it is on the shown day. */
  private readonly ownPlace = computed(() => {
    const details = this.move.moving()?.details;
    return details && details.date === this.store.date()
      ? {
          doctorId: details.doctorId,
          start: toMinutes(details.start),
          end: toMinutes(details.end),
        }
      : null;
  });

  /** The shown date in words, for the name of a free slot. */
  protected readonly dateText = computed(() =>
    dateLabel(this.store.date(), this.language.language()),
  );

  protected readonly color = specialtyColor;
  protected readonly startTime = toTime;
  protected readonly greyLook = greyLook;
  protected readonly rebookingCard = REBOOKING_CARD;

  constructor() {
    const clock = setInterval(() => this.now.set(toMinutes(this.nowTime())), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
    // Opened on today, within the shown hours: bring the current time into view, once.
    afterRenderEffect(() => {
      const grid = this.grid();
      if (this.wentToNow || !grid) {
        return;
      }
      this.wentToNow = true;
      // An appointment from the search goes to itself instead.
      if (this.store.foundId() || !this.nowTop(grid.axis)) {
        return;
      }
      const frame = this.host.nativeElement.querySelector<HTMLElement>(
        '[data-testid="schedule-grid"]',
      );
      const line = this.host.nativeElement.querySelector<HTMLElement>('[data-testid="now-line"]');
      if (frame && line) {
        // Only the calendar scrolls, not the page.
        const top = line.getBoundingClientRect().top - frame.getBoundingClientRect().top;
        frame.scrollTop += top - frame.clientHeight / 2;
      }
    });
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

  protected isOwn(doctorId: string, start: number, end: number): boolean {
    const own = this.ownPlace();
    return !!own && own.doctorId === doctorId && start < own.end && own.start < end;
  }

  /** Where the line of now is, on today within the shown hours; else null. */
  protected nowTop(axis: { start: number; end: number }): { rem: number } | null {
    const now = this.now();
    return this.store.date() === this.today() && now >= axis.start && now <= axis.end
      ? { rem: this.rem(now - axis.start) }
      : null;
  }

  /**
   * The lines of the free slots, drawn over a time without work so the sheet reads as one: a line
   * at the end of every slot, a stronger one at every hour. Colors are the theme's.
   */
  protected slotLines(start: number, slotMinutes: number): Record<string, string> {
    const slot = slotMinutes > 0 ? slotMinutes : 30;
    const line = (color: string) =>
      `linear-gradient(to top, var(--color-${color}) 1px, transparent 1px)`;
    return {
      'background-image': `${line('ink-200')}, ${line('ink-100')}`,
      'background-size': `100% ${this.rem(60)}rem, 100% ${this.rem(slot)}rem`,
      // From the hour and from the slot before the block, so the lines meet their neighbours'.
      'background-position': `0 -${this.rem(start % 60)}rem, 0 -${this.rem(start % slot)}rem`,
    };
  }

  protected rem(minutes: number): number {
    return minutes * REM_PER_MINUTE;
  }
}
