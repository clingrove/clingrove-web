import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Dir } from '@angular/cdk/bidi';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgCheckChip, ClgDialogService, ClgSelect, localName } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { TODAY } from '../configuration/closed-dates';
import { Booking } from './booking';
import { DoctorFilter } from './doctor-filter';
import { openFindAppointment } from './find-appointment-dialog';
import { MiniCalendar } from './mini-calendar';
import { ScheduleAccess } from './schedule-access';
import { SIDE_PANEL } from './schedule-layout';
import { GROUP_BY } from './schedule-preferences';
import { SCHEDULE_VIEWS, rangeTitle } from './schedule-range';
import { ScheduleStore } from './schedule.store';

/** Under the dates, from their start edge; above them when there is no room below. */
const POSITIONS: ConnectedPosition[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
];

/** With a panel beside the calendar, what is in it is not also here on a wide screen. */
const WIDE = SIDE_PANEL ? { inPanel: '2xl:hidden' } : { inPanel: '' };

/**
 * The bar over the calendar. First line: when (previous, today and next as one control, and the
 * dates, which open a month), the search for an appointment, a walk-in, and the view. Second line: what to
 * show (the center, then its doctors in one list of specialties) and how they are grouped.
 */
@Component({
  selector: 'clg-schedule-toolbar',
  imports: [
    CdkConnectedOverlay,
    CdkOverlayOrigin,
    CdkTrapFocus,
    ClgButton,
    ClgCheckChip,
    ClgSelect,
    Dir,
    DoctorFilter,
    FormsModule,
    MiniCalendar,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'classes()' },
  template: `
    @if (store.centerId() || access.findsAppointments()) {
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2 p-2 sm:px-3">
        @if (store.centerId()) {
          <!-- One control in three parts, as in a calendar app. -->
          <div class="isolate flex">
            <button
              clgButton
              variant="neutral"
              class="rounded-e-none px-2.5 focus-visible:z-10"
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
            <button
              clgButton
              variant="neutral"
              class="-ms-px rounded-none focus-visible:z-10"
              type="button"
              data-testid="today"
              (click)="store.goToToday()"
            >
              {{ 'scheduler.schedule.today' | transloco }}
            </button>
            <button
              clgButton
              variant="neutral"
              class="-ms-px rounded-s-none px-2.5 focus-visible:z-10"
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
          </div>
          <!--
          On a wide screen the month in the panel beside the calendar marks these dates, so they
          are not written twice: there they are for a screen reader only.
        -->
          @if (sidePanel) {
            <h3
              class="font-(family-name:--clg-font-body) text-sm font-semibold text-ink-800 2xl:sr-only"
              aria-live="polite"
              data-testid="date-title"
            >
              {{ title() }}
            </h3>
          } @else {
            <!-- The dates open a month to pick another date from. In the font of the controls beside them, not of a heading. -->
            <h3
              class="font-(family-name:--clg-font-body) text-sm font-medium"
              aria-live="polite"
              data-testid="date-title"
            >
              <button
                cdkOverlayOrigin
                #dates="cdkOverlayOrigin"
                type="button"
                class="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-ink-400 bg-surface px-3 text-start font-medium text-ink-900 transition-colors hover:border-forest-700 focus-visible:outline-2 focus-visible:outline-forest-700 motion-reduce:transition-none"
                aria-haspopup="dialog"
                data-testid="date-picker"
                [attr.aria-expanded]="picking()"
                (click)="picking.set(true)"
              >
                <!-- A field of dates: the sign of a calendar before them, the arrow of a list after. -->
                <svg
                  class="size-4 shrink-0 text-ink-500"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
                  <path d="M3 8.5h14M7 2.5v3.5M13 2.5v3.5" />
                </svg>
                <span class="tabular-nums">{{ title() }}</span>
                <svg
                  class="size-4 shrink-0 text-ink-500"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fill-rule="evenodd"
                    d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
                    clip-rule="evenodd"
                  />
                </svg>
              </button>
            </h3>
            <ng-template
              cdkConnectedOverlay
              cdkConnectedOverlayHasBackdrop
              cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
              cdkConnectedOverlayPush
              [cdkConnectedOverlayOrigin]="dates"
              [cdkConnectedOverlayOpen]="picking()"
              [cdkConnectedOverlayPositions]="positions"
              (backdropClick)="picking.set(false)"
              (detach)="picking.set(false)"
            >
              <div
                cdkTrapFocus
                cdkTrapFocusAutoCapture
                class="w-78 max-w-[calc(100vw-2rem)] rounded-lg border border-ink-200 bg-surface p-3 shadow-lg"
                role="dialog"
                aria-modal="true"
                data-testid="date-popover"
                [attr.aria-label]="'scheduler.schedule.goToDate' | transloco"
                [dir]="language.direction()"
              >
                <clg-mini-calendar
                  [date]="store.date()"
                  [range]="store.view() === 'month' ? null : store.range()"
                  [today]="today()"
                  (pick)="store.goToDate($event); picking.set(false)"
                />
                <!-- Back from looking around, without closing the month first. -->
                <div class="mt-2 flex justify-end border-t border-ink-200 pt-2">
                  <button
                    clgButton
                    variant="ghost"
                    type="button"
                    data-testid="date-popover-today"
                    (click)="store.goToToday(); picking.set(false)"
                  >
                    {{ 'scheduler.schedule.today' | transloco }}
                  </button>
                </div>
              </div>
            </ng-template>
          }
        }
        @if (access.findsAppointments()) {
          <!-- Looks like a search box and opens the search; it is there before a center is chosen. -->
          <button
            type="button"
            class="flex min-h-10 min-w-56 flex-1 cursor-pointer items-center gap-2 rounded-md border border-ink-400 bg-surface px-3 py-2 text-start text-sm text-ink-600 transition-colors hover:border-forest-700 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-forest-700 disabled:cursor-default disabled:bg-ink-100 disabled:hover:border-ink-400 disabled:hover:text-ink-600 motion-reduce:transition-none"
            aria-haspopup="dialog"
            data-testid="find-appointment"
            [disabled]="store.moving()"
            (click)="find()"
          >
            <svg
              class="size-4 shrink-0"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 3.5 3.5" />
            </svg>
            <span class="min-w-0 truncate">{{ 'scheduler.schedule.find.action' | transloco }}</span>
          </button>
        }
        @if (store.centerId() && access.addsWalkIns()) {
          <!-- Always for today, whatever date or view is open. -->
          <button
            clgButton
            type="button"
            aria-haspopup="dialog"
            data-testid="walk-in"
            (click)="booking.walkIn()"
          >
            {{ 'scheduler.schedule.walkIn.action' | transloco }}
          </button>
        }
        @if (store.centerId()) {
          <div
            class="isolate flex sm:ms-auto"
            role="radiogroup"
            data-testid="view"
            [attr.aria-label]="'scheduler.schedule.view.label' | transloco"
          >
            @for (view of views; track view) {
              <label clgCheckChip joined>
                <input
                  type="radio"
                  name="clg-schedule-view"
                  [value]="view"
                  [checked]="store.view() === view"
                  [disabled]="store.moving()"
                  (change)="store.setView(view)"
                />
                <span>{{ 'scheduler.schedule.view.' + view | transloco }}</span>
              </label>
            }
          </div>
        }
      </div>
    }
    @if (access.picksCenter(centers().length)) {
      <!-- What to show: the center, then its doctors; how they are grouped is at the end. -->
      <div class="flex flex-wrap items-center gap-2 p-2 sm:px-3">
        <!-- With the panel, the center and the doctors are there on a wide screen. -->
        <clg-select
          inline
          class="max-sm:w-full"
          [class]="wide.inPanel"
          labelKey="scheduler.configuration.centerPicker"
          data-testid="center-picker"
          [placeholderKey]="store.centerId() ? undefined : 'common.choose'"
          [options]="centers()"
          [ngModel]="store.centerId()"
          [disabled]="store.moving()"
          (ngModelChange)="store.setCenter($event)"
        />
        @if (store.centerId() && access.choosesDoctors()) {
          <clg-doctor-filter class="max-sm:w-full sm:min-w-52" [class]="wide.inPanel" />
          <clg-select
            inline
            class="max-sm:w-full sm:ms-auto"
            labelKey="scheduler.schedule.groupBy.label"
            data-testid="group-by"
            [options]="groupings"
            [ngModel]="store.groupBy()"
            (ngModelChange)="store.setGroupBy($event)"
          />
        }
      </div>
    }
  `,
})
export class ScheduleToolbar {
  protected readonly store = inject(ScheduleStore);
  protected readonly access = inject(ScheduleAccess);
  protected readonly language = inject(LanguageService);
  protected readonly booking = inject(Booking);
  private readonly dialogs = inject(ClgDialogService);
  private readonly injector = inject(Injector);

  /** Without a center or the search, on a wide screen, nothing is in it: the centers are in the panel. */
  protected readonly classes = computed(
    () =>
      'flex flex-col divide-y divide-ink-200 rounded-lg border border-ink-200 bg-surface shadow-xs' +
      (this.store.centerId() ||
      this.access.findsAppointments() ||
      this.access.picksCenter(this.centers().length)
        ? ''
        : ' hidden'),
  );

  protected readonly sidePanel = SIDE_PANEL;
  protected readonly wide = WIDE;
  protected readonly positions = POSITIONS;
  protected readonly today = inject(TODAY);
  /** The month under the dates is open. */
  protected readonly picking = signal(false);

  protected readonly views = SCHEDULE_VIEWS;
  protected readonly groupings = GROUP_BY.map((value) => ({
    value,
    labelKey: `scheduler.schedule.groupBy.${value}`,
  }));
  protected readonly centers = computed(() =>
    (this.store.centers() ?? []).map((center) => ({
      value: center.id,
      label: localName(center, this.language.language()),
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
}
