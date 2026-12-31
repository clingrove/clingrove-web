import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { localName } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { TODAY } from '../configuration/closed-dates';
import { DoctorTree } from './doctor-tree';
import { MiniCalendar } from './mini-calendar';
import { RebookingAction } from './rebooking-action';
import { ScheduleAccess } from './schedule-access';
import { ScheduleStore } from './schedule.store';

const CARD = 'rounded-lg border border-ink-200 bg-surface shadow-xs';
/** The name of a part of the panel, like the small line over the title of a page. */
const LABEL = 'text-xs font-semibold tracking-[0.2em] text-ink-600 uppercase';

/**
 * The panel beside the calendar on a wide screen: a month to jump to a date, what needs
 * rebooking, the centers as a list, and the specialties with their doctors to tick. The page hides it on narrower screens, where the toolbar has the center as a list box.
 */
@Component({
  selector: 'clg-schedule-side',
  imports: [DoctorTree, MiniCalendar, RebookingAction, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col gap-3' },
  template: `
    @if (store.centerId()) {
      <div class="${CARD} shrink-0 p-3">
        <clg-mini-calendar
          [date]="store.date()"
          [range]="store.view() === 'month' ? null : store.range()"
          [today]="today()"
          (pick)="store.goToDate($event)"
        />
      </div>
    }
    <!-- Shows nothing by itself while there is nothing to say. -->
    <clg-rebooking-action
      class="flex shrink-0 flex-col items-center empty:hidden [&>button]:w-full"
      idPrefix="side-"
    />
    @if (access.picksCenter(centers().length)) {
      <div
        class="flex max-h-56 shrink-0 flex-col gap-1.5"
        role="group"
        aria-labelledby="clg-schedule-centers"
      >
        <p class="${LABEL} px-1" id="clg-schedule-centers">
          {{ 'scheduler.configuration.centerPicker' | transloco }}
        </p>
        <ul
          class="${CARD} flex min-h-0 flex-col gap-0.5 overflow-y-auto p-1.5"
          data-testid="center-list"
        >
          @for (center of centers(); track center.id) {
            @let chosen = center.id === store.centerId();
            <li>
              <button
                type="button"
                class="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-md border-s-4 px-3 py-2 text-start text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 disabled:cursor-default disabled:opacity-60 focus-visible:outline-forest-700 motion-reduce:transition-none"
                data-testid="center-option"
                [class]="
                  chosen
                    ? 'border-forest-700 bg-forest-50 font-semibold text-forest-800'
                    : 'border-transparent text-ink-800 hover:bg-ink-50'
                "
                [attr.data-center]="center.id"
                [attr.aria-pressed]="chosen"
                [disabled]="store.moving() && !chosen"
                (click)="chosen || store.setCenter(center.id)"
              >
                <span class="min-w-0 truncate">{{ center.name }}</span>
                @if (chosen) {
                  <svg
                    class="size-4 shrink-0"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    aria-hidden="true"
                  >
                    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
                  </svg>
                }
              </button>
            </li>
          }
        </ul>
      </div>
    }
    @if (store.centerId() && access.choosesDoctors() && store.specialties()?.length) {
      <!-- Takes the height that is left and scrolls inside; never smaller than a few rows. -->
      <clg-doctor-tree class="min-h-48 flex-1" />
    }
  `,
})
export class ScheduleSide {
  protected readonly store = inject(ScheduleStore);
  protected readonly access = inject(ScheduleAccess);
  protected readonly today = inject(TODAY);
  private readonly language = inject(LanguageService);

  protected readonly centers = computed(() =>
    (this.store.centers() ?? []).map((center) => ({
      id: center.id,
      name: localName(center, this.language.language()),
    })),
  );
}
