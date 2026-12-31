import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgButton,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AppointmentMove } from './appointment-move';
import { AppointmentOpener } from './appointment-opener';
import { Booking } from './booking';
import { DayView } from './day-view';
import { MonthView } from './month-view';
import { RebookingStore } from './rebooking.store';
import { ScheduleAccess } from './schedule-access';
import { ScheduleActions } from './schedule-actions';
import { SIDE_PANEL } from './schedule-layout';
import { ScheduleSide } from './schedule-side';
import { ScheduleSkeleton } from './schedule-skeleton';
import { ScheduleToolbar } from './schedule-toolbar';
import { ScheduleStore } from './schedule.store';
import { WeekView } from './week-view';

/**
 * The schedule of one center: the toolbar and the calendar by day, week or month, and on a wide
 * screen a panel beside them with a month to pick a date from and the centers.
 */
@Component({
  selector: 'clg-schedule-page',
  imports: [
    ClgAlert,
    ClgButton,
    ClgEmptyState,
    ClgPageHeader,
    ClgProgressBar,
    DayView,
    MonthView,
    RouterLink,
    ScheduleActions,
    ScheduleSide,
    ScheduleSkeleton,
    ScheduleToolbar,
    TranslocoPipe,
    WeekView,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    AppointmentMove,
    AppointmentOpener,
    Booking,
    RebookingStore,
    ScheduleAccess,
    ScheduleStore,
  ],
  template: `
    <!-- As wide as the window, unlike the other pages: every column of the calendar counts. -->
    <!-- The day and the week fit the screen: 8.25rem is the header of the shell and the page's padding. -->
    <section
      class="flex flex-col gap-4"
      [class]="store.view() === 'month' ? '' : 'md:max-h-[max(100dvh-8.25rem,36rem)]'"
    >
      <clg-page-header eyebrowKey="scheduler.eyebrow" titleKey="scheduler.schedule.title">
        @if (store.centers()?.length && (access.addsAppointments() || access.managesAbsences())) {
          <clg-schedule-actions clgPageHeaderActions />
        }
      </clg-page-header>
      @if (store.centers(); as centers) {
        @if (centers.length === 0) {
          <clg-empty-state data-testid="no-centers" titleKey="scheduler.configuration.noCenters" />
        } @else {
          <div class="flex min-h-0 flex-1 gap-4">
            <!-- Only where there is room beside the calendar; else the toolbar has the center. -->
            @if (sidePanel) {
              <clg-schedule-side class="w-78 shrink-0 max-2xl:hidden" />
            }
            <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
              <clg-schedule-toolbar />
              @if (move.shown(); as moving) {
                <!-- Move mode: whose appointment, where it is now, and the way out. -->
                <div
                  class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-amber-600 bg-amber-50 px-3 py-2 text-sm text-amber-800 focus-visible:outline-2 focus-visible:outline-forest-700"
                  role="group"
                  tabindex="-1"
                  data-testid="move-bar"
                  [attr.aria-label]="'scheduler.schedule.move.bar' | transloco"
                >
                  <p class="flex min-w-0 flex-1 basis-64 flex-wrap gap-x-3 gap-y-1">
                    <span class="font-semibold">{{
                      'scheduler.schedule.move.moving' | transloco
                    }}</span>
                    <span class="font-semibold break-words" data-testid="move-bar-patient">{{
                      moving.patient
                    }}</span>
                    <span class="break-words" data-testid="move-bar-doctor">{{
                      moving.doctor
                    }}</span>
                    <span data-testid="move-bar-date">{{ moving.date }}</span>
                    <span class="tabular-nums" data-testid="move-bar-time">{{ moving.time }}</span>
                  </p>
                  <p class="basis-full text-xs" data-testid="move-bar-hint">
                    {{ 'scheduler.schedule.move.hint' | transloco }}
                  </p>
                  <button clgButton type="button" data-testid="move-stop" (click)="move.stop()">
                    {{ 'scheduler.schedule.move.stop' | transloco }}
                  </button>
                </div>
              }
              @if (move.offersList()) {
                <!-- Moved from the needs-rebooking list, which still has appointments. -->
                <div
                  class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-forest-200 bg-forest-50 px-3 py-2 text-sm text-forest-800"
                  role="status"
                  data-testid="move-list-offer"
                >
                  <span class="min-w-0 flex-1 basis-64">{{
                    'scheduler.schedule.move.listOffer' | transloco
                  }}</span>
                  <button
                    clgButton
                    type="button"
                    aria-haspopup="dialog"
                    data-testid="move-list-back"
                    (click)="move.openList()"
                  >
                    {{ 'scheduler.schedule.move.listBack' | transloco }}
                  </button>
                  <button
                    clgButton
                    variant="ghost"
                    type="button"
                    data-testid="move-list-dismiss"
                    (click)="move.dismissList()"
                  >
                    {{ 'scheduler.schedule.walkIn.dismiss' | transloco }}
                  </button>
                </div>
              }
              @if (draftPatient(); as patient) {
                <!-- A booking whose time was taken waits here for another free slot. -->
                <div
                  class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-forest-200 bg-forest-50 px-3 py-2 text-sm text-forest-800 focus-visible:outline-2 focus-visible:outline-forest-700"
                  tabindex="-1"
                  data-testid="booking-draft"
                >
                  <span class="min-w-0 flex-1 basis-64">{{
                    'scheduler.schedule.book.chooseTime' | transloco: { patient }
                  }}</span>
                  <button
                    clgButton
                    type="button"
                    data-testid="booking-forget"
                    (click)="booking.forget()"
                  >
                    {{ 'scheduler.schedule.book.forget' | transloco }}
                  </button>
                </div>
              }
              @if (arrivedPatient(); as patient) {
                <!-- The walk-in is saved; a provisional patient can be registered in full now. -->
                <div
                  class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-forest-200 bg-forest-50 px-3 py-2 text-sm text-forest-800"
                  role="status"
                  data-testid="walkin-provisional"
                >
                  <span class="min-w-0 flex-1 basis-64">{{
                    'scheduler.schedule.walkIn.provisional' | transloco: { patient }
                  }}</span>
                  @if (booking.completesRegistration) {
                    <button
                      clgButton
                      type="button"
                      data-testid="walkin-complete"
                      (click)="booking.completeRegistration()"
                    >
                      {{ 'scheduler.schedule.walkIn.complete' | transloco }}
                    </button>
                  }
                  <button
                    clgButton
                    variant="ghost"
                    type="button"
                    data-testid="walkin-dismiss"
                    (click)="booking.forgetArrived()"
                  >
                    {{ 'scheduler.schedule.walkIn.dismiss' | transloco }}
                  </button>
                </div>
              }
              @if (!store.centerId()) {
                <clg-empty-state
                  data-testid="choose-center"
                  titleKey="scheduler.configuration.choose.title"
                  messageKey="scheduler.schedule.chooseMessage"
                />
              } @else if (store.failed()) {
                <clg-alert data-testid="load-error">
                  {{ 'scheduler.configuration.loadFailed' | transloco }}
                </clg-alert>
                <div>
                  <button clgButton type="button" data-testid="retry" (click)="store.retry()">
                    {{ 'scheduler.configuration.retry' | transloco }}
                  </button>
                </div>
              } @else {
                @if (store.loading()) {
                  @if (store.schedule() || nothingToShow()) {
                    <clg-progress-bar data-testid="loading" />
                  } @else {
                    <clg-schedule-skeleton data-testid="loading" [view]="store.view()" />
                  }
                }
                <!-- Always there and only filled after a failure: announced once, not every 30 seconds. -->
                <p
                  class="text-sm text-ink-700"
                  role="status"
                  data-testid="last-updated"
                  [class.sr-only]="store.staleSince() === null"
                >
                  @if (store.staleSince(); as time) {
                    {{ 'scheduler.schedule.lastUpdated' | transloco: { time } }}
                  }
                </p>
                @if (store.specialties(); as specialties) {
                  @if (store.centerWithoutHours() && store.schedule()) {
                    <clg-empty-state
                      data-testid="center-without-hours"
                      titleKey="scheduler.schedule.noHours.title"
                      [messageKey]="
                        'scheduler.schedule.noHours.' +
                        (access.configures() ? 'message' : 'askAdmin')
                      "
                    >
                      @if (access.configures()) {
                        <a
                          clgButton
                          class="mt-2"
                          routerLink="../configuration"
                          data-testid="open-configuration"
                          >{{ 'scheduler.schedule.noHours.action' | transloco }}</a
                        >
                      }
                    </clg-empty-state>
                  } @else if (specialties.length === 0) {
                    <clg-empty-state
                      data-testid="no-doctors"
                      titleKey="scheduler.configuration.doctor.noDoctors"
                    />
                  } @else if (store.visibleDoctors().length === 0) {
                    <clg-empty-state
                      data-testid="nothing-selected"
                      titleKey="scheduler.schedule.nothingSelected.title"
                      messageKey="scheduler.schedule.nothingSelected.message"
                    />
                  } @else if (store.view() === 'day') {
                    <clg-day-view />
                  } @else if (store.view() === 'week') {
                    <clg-week-view />
                  } @else {
                    <clg-month-view />
                  }
                }
              }
            </div>
          </div>
        }
      } @else if (store.centersFailed()) {
        <clg-alert data-testid="centers-error">
          {{ 'scheduler.configuration.loadFailed' | transloco }}
        </clg-alert>
        <div>
          <button clgButton type="button" data-testid="retry-centers" (click)="store.loadCenters()">
            {{ 'scheduler.configuration.retry' | transloco }}
          </button>
        </div>
      } @else {
        <clg-progress-bar />
      }
    </section>
  `,
})
export class SchedulePage {
  protected readonly store = inject(ScheduleStore);
  protected readonly access = inject(ScheduleAccess);
  protected readonly booking = inject(Booking);
  protected readonly move = inject(AppointmentMove);
  private readonly language = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly sidePanel = SIDE_PANEL;

  /** The name of the patient whose booking waits for another time. */
  protected readonly draftPatient = computed(() => {
    const patient = this.booking.draft()?.patient;
    return patient
      ? localName(patient, this.language.language()) || patient.nameAr || patient.nameEn
      : null;
  });

  /** The name of the provisional patient who has just arrived as a walk-in. */
  protected readonly arrivedPatient = computed(() => {
    const patient = this.booking.arrived();
    return patient
      ? localName(patient, this.language.language()) || patient.nameAr || patient.nameEn
      : null;
  });

  /** A message takes the place of the calendar, also while another range loads. */
  protected readonly nothingToShow = computed(
    () => this.store.specialties() !== null && this.store.visibleDoctors().length === 0,
  );

  constructor() {
    // The slot that was pressed is booked now and its button is gone: the focus goes to the note.
    // The button that started the move is gone with its dialog: the focus goes to the bar.
    afterRenderEffect(() => {
      if (this.move.moving()) {
        this.host.nativeElement
          .querySelector<HTMLElement>('[data-testid="move-bar"]')
          ?.focus({ preventScroll: true });
      }
    });
    afterRenderEffect(() => {
      if (this.booking.draft()) {
        this.host.nativeElement
          .querySelector<HTMLElement>('[data-testid="booking-draft"]')
          ?.focus({ preventScroll: true });
      }
    });
  }
}
