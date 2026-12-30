import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ClgAlert, ClgButton, ClgEmptyState, ClgPageHeader, ClgProgressBar } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { DayView } from './day-view';
import { MonthView } from './month-view';
import { RebookingStore } from './rebooking.store';
import { ScheduleAccess } from './schedule-access';
import { ScheduleActions } from './schedule-actions';
import { ScheduleSkeleton } from './schedule-skeleton';
import { ScheduleToolbar } from './schedule-toolbar';
import { ScheduleStore } from './schedule.store';
import { WeekView } from './week-view';

/** The schedule of one center: the toolbar and the calendar by day, week or month. */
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
    ScheduleSkeleton,
    ScheduleToolbar,
    TranslocoPipe,
    WeekView,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [RebookingStore, ScheduleAccess, ScheduleStore],
  template: `
    <!-- The day and the week fit the screen: 8.25rem is the header of the shell and the page's padding. -->
    <section
      class="mx-auto flex max-w-screen-2xl flex-col gap-4"
      [class]="store.view() === 'month' ? '' : 'md:max-h-[max(100dvh-8.25rem,36rem)]'"
    >
      <clg-page-header eyebrowKey="scheduler.eyebrow" titleKey="scheduler.schedule.title">
        @if (store.centers()?.length && (access.findsAppointments() || access.managesAbsences())) {
          <clg-schedule-actions clgPageHeaderActions />
        }
      </clg-page-header>
      @if (store.centers(); as centers) {
        @if (centers.length === 0) {
          <clg-empty-state data-testid="no-centers" titleKey="scheduler.configuration.noCenters" />
        } @else {
          <clg-schedule-toolbar />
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
                    'scheduler.schedule.noHours.' + (access.configures() ? 'message' : 'askAdmin')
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

  /** A message takes the place of the calendar, also while another range loads. */
  protected readonly nothingToShow = computed(
    () => this.store.specialties() !== null && this.store.visibleDoctors().length === 0,
  );
}
