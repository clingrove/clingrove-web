import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgDialog,
  ClgDialogService,
  ClgEmptyState,
  ClgInput,
  ClgProgressBar,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subject, catchError, map, merge, of, startWith, switchMap, timer } from 'rxjs';

import { dateLabel } from '../configuration/closed-dates';
import { rangeText } from '../configuration/week-hours';
import { SchedulerApi } from '../data/scheduler-api';
import { SchedulerCenter } from '../data/scheduler-centers';
import { AppointmentSearchResult } from '../data/scheduler.models';
import { appointmentSearch } from './appointment-search';

export interface FindAppointmentData {
  /** For the names of the centers. */
  centers: readonly SchedulerCenter[];
}

type SearchState =
  | { kind: 'idle' | 'loading' | 'failed' }
  | { kind: 'done'; results: readonly AppointmentSearchResult[] };

/** Typing pauses this long before a request. */
const PAUSE_MS = 300;

/**
 * Closes with the chosen appointment, or with nothing. Pass the opener's injector: the app provides
 * SchedulerApi on the route, which a dialog does not see by itself.
 */
export function openFindAppointment(
  dialogs: ClgDialogService,
  injector: Injector,
  data: FindAppointmentData,
) {
  return dialogs.open<AppointmentSearchResult, FindAppointmentData>(FindAppointmentDialog, {
    data,
    injector,
    // Not the close button, which comes first.
    autoFocus: 'input',
  });
}

/**
 * Finds a patient's upcoming appointments by mobile or name. What is typed and found lives in this
 * component only, never in a URL, a log or storage, and is gone when the dialog closes.
 */
@Component({
  selector: 'clg-find-appointment-dialog',
  imports: [
    ClgAlert,
    ClgBadge,
    ClgButton,
    ClgDialog,
    ClgEmptyState,
    ClgInput,
    ClgProgressBar,
    ReactiveFormsModule,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="scheduler.schedule.find.title">
      <div class="flex flex-col gap-4" role="search">
        <clg-input
          dir="auto"
          labelKey="scheduler.schedule.find.label"
          hintKey="scheduler.schedule.find.hint"
          data-testid="find-query"
          [formControl]="query"
        />
        <!-- Always on the page: a live region is only read when its text changes. -->
        <p class="sr-only" role="status" data-testid="find-status">
          @switch (state().kind) {
            @case ('loading') {
              {{ 'scheduler.schedule.find.loading' | transloco }}
            }
            @case ('done') {
              {{ 'scheduler.schedule.find.count' | transloco: { count: results().length } }}
            }
          }
        </p>
        @switch (state().kind) {
          @case ('loading') {
            <clg-progress-bar data-testid="find-loading" />
          }
          @case ('failed') {
            <clg-alert data-testid="find-error">
              {{ 'scheduler.schedule.find.failed' | transloco }}
            </clg-alert>
            <div>
              <button clgButton type="button" data-testid="find-retry" (click)="retry.next()">
                {{ 'scheduler.configuration.retry' | transloco }}
              </button>
            </div>
          }
          @case ('done') {
            @if (results().length === 0) {
              <clg-empty-state
                data-testid="find-empty"
                titleKey="scheduler.schedule.find.empty.title"
                messageKey="scheduler.schedule.find.empty.message"
              />
            } @else {
              <ul
                class="flex max-h-[50vh] flex-col divide-y divide-ink-200 overflow-y-auto rounded-md border border-ink-200"
              >
                @for (item of results(); track item.centerId + ' ' + item.id) {
                  <li>
                    <button
                      type="button"
                      class="flex w-full flex-col gap-1 px-3 py-2 text-start text-sm text-ink-700 hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700"
                      data-testid="find-result"
                      (click)="ref.close(item)"
                    >
                      <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span class="font-semibold text-ink-900" data-testid="find-patient">{{
                          patientOf(item)
                        }}</span>
                        <clg-badge
                          data-testid="find-state"
                          [tone]="item.status === 'ARRIVED' ? 'success' : 'info'"
                          >{{
                            'scheduler.schedule.dayView.status.' + item.status | transloco
                          }}</clg-badge
                        >
                        @if (item.needsRebooking) {
                          <clg-badge tone="warning" data-testid="find-rebooking">{{
                            'scheduler.schedule.find.needsRebooking' | transloco
                          }}</clg-badge>
                        }
                      </span>
                      <span class="flex flex-wrap gap-x-2 font-semibold text-ink-900">
                        <span data-testid="find-date">{{ dateOf(item) }}</span>
                        <span class="tabular-nums" data-testid="find-time">{{ timeOf(item) }}</span>
                      </span>
                      <span class="flex flex-wrap gap-x-1.5 max-sm:text-xs">
                        <span data-testid="find-doctor">{{ doctorOf(item) }}</span>
                        <span aria-hidden="true">·</span>
                        <span data-testid="find-center">{{ centerOf(item) }}</span>
                        <span aria-hidden="true">·</span>
                        <span class="text-ink-600" data-testid="find-mobile">{{
                          'scheduler.schedule.find.mobile' | transloco: { digits: item.mobileLast3 }
                        }}</span>
                      </span>
                    </button>
                  </li>
                }
              </ul>
            }
          }
        }
      </div>
    </clg-dialog>
  `,
})
export class FindAppointmentDialog {
  protected readonly ref =
    inject<DialogRef<AppointmentSearchResult, FindAppointmentDialog>>(DialogRef);
  private readonly data = inject<FindAppointmentData>(DIALOG_DATA);
  private readonly api = inject(SchedulerApi);
  private readonly language = inject(LanguageService);

  protected readonly query = new FormControl('', { nonNullable: true });
  protected readonly retry = new Subject<void>();
  protected readonly state = signal<SearchState>({ kind: 'idle' });
  protected readonly results = computed(() => {
    const state = this.state();
    return state.kind === 'done' ? state.results : [];
  });

  constructor() {
    merge(this.query.valueChanges.pipe(map(() => PAUSE_MS)), this.retry.pipe(map(() => 0)))
      .pipe(
        // Every change cancels the request before it and takes its results away.
        switchMap((pause) => this.search(pause)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
  }

  protected patientOf(item: AppointmentSearchResult): string {
    return this.nameOf({ nameAr: item.patientNameAr, nameEn: item.patientNameEn });
  }

  protected doctorOf(item: AppointmentSearchResult): string {
    return this.nameOf({ nameAr: item.doctorNameAr, nameEn: item.doctorNameEn });
  }

  protected centerOf({ centerId }: AppointmentSearchResult): string {
    const center = this.data.centers.find(({ id }) => id === centerId);
    return center ? this.nameOf(center) : '';
  }

  protected dateOf({ date }: AppointmentSearchResult): string {
    return dateLabel(date, this.language.language());
  }

  protected timeOf({ start, end }: AppointmentSearchResult): string {
    return rangeText({ from: start, to: end });
  }

  private nameOf(item: { nameAr: string; nameEn: string }): string {
    return localName(item, this.language.language());
  }

  private search(pause: number) {
    const request = appointmentSearch(this.query.value);
    if (!request) {
      return of<SearchState>({ kind: 'idle' });
    }
    return timer(pause).pipe(
      switchMap(() => this.api.searchAppointments(request)),
      map((results): SearchState => ({ kind: 'done', results })),
      catchError(() => of<SearchState>({ kind: 'failed' })),
      startWith<SearchState>({ kind: 'loading' }),
    );
  }
}
