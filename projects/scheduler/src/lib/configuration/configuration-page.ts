import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgButton,
  ClgConfirmService,
  ClgEmptyState,
  ClgPageHeader,
  ClgProgressBar,
  ClgSelect,
  localName,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';

import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { CenterConfig } from '../data/scheduler.models';
import { AppointmentTypesCard } from './appointment-types-card';
import { CenterSettingsCard } from './center-settings-card';
import { ClosedDatesCard } from './closed-dates-card';
import { confirmLeave } from './confirm-leave';
import { DoctorHoursCard } from './doctor-hours-card';

/**
 * Scheduling configuration: choose a center, then edit its settings, closed dates and doctors'
 * hours. Below them, outside the picker's scope, what the whole organization shares.
 */
@Component({
  selector: 'clg-scheduler-configuration-page',
  imports: [
    AppointmentTypesCard,
    CenterSettingsCard,
    ClgAlert,
    ClgButton,
    ClgEmptyState,
    ClgPageHeader,
    ClgProgressBar,
    ClgSelect,
    ClosedDatesCard,
    DoctorHoursCard,
    ReactiveFormsModule,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header eyebrowKey="scheduler.eyebrow" titleKey="scheduler.configuration.title">
        <p class="text-sm text-ink-600">{{ 'scheduler.configuration.hint' | transloco }}</p>
        @if (centers()?.length) {
          <clg-select
            clgPageHeaderActions
            class="block w-64 sm:w-72"
            labelKey="scheduler.configuration.centerPicker"
            data-testid="center-picker"
            [placeholderKey]="centerId() ? undefined : 'common.choose'"
            [options]="options()"
            [formControl]="picker"
          />
        }
      </clg-page-header>
      @if (centers(); as list) {
        @if (list.length === 0) {
          <clg-empty-state titleKey="scheduler.configuration.noCenters" />
        } @else {
          @if (centerId(); as id) {
            <clg-center-settings-card [centerId]="id" (loaded)="config.set($event)" />
            <clg-closed-dates-card [centerId]="id" [centers]="list" />
            @if (config(); as center) {
              <clg-doctor-hours-card [center]="center" [centers]="list" />
            }
          } @else {
            <clg-empty-state
              data-testid="choose-center"
              titleKey="scheduler.configuration.choose.title"
              messageKey="scheduler.configuration.choose.message"
            />
          }
        }
      } @else if (failed()) {
        <clg-alert data-testid="centers-error">
          {{ 'scheduler.configuration.loadFailed' | transloco }}
        </clg-alert>
        <div>
          <button clgButton type="button" data-testid="retry-centers" (click)="loadCenters()">
            {{ 'scheduler.configuration.retry' | transloco }}
          </button>
        </div>
      } @else {
        <clg-progress-bar />
      }
      <!-- Not under the center picker: these are the same in every center. -->
      <section
        class="flex flex-col gap-4 border-t border-ink-200 pt-6"
        aria-labelledby="clg-organization-settings"
        data-testid="organization-settings"
      >
        <div class="flex flex-col gap-1">
          <h2 class="text-lg" id="clg-organization-settings">
            {{ 'scheduler.configuration.organization.title' | transloco }}
          </h2>
          <p class="text-sm text-ink-600">
            {{ 'scheduler.configuration.organization.hint' | transloco }}
          </p>
        </div>
        <clg-appointment-types-card />
      </section>
    </section>
  `,
})
export class ConfigurationPage {
  private readonly source = inject(SCHEDULER_CENTERS);
  private readonly language = inject(LanguageService);
  private readonly confirm = inject(ClgConfirmService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly centers = signal<readonly SchedulerCenter[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly centerId = signal('');
  protected readonly picker = new FormControl('', { nonNullable: true });
  protected readonly options = computed(() =>
    (this.centers() ?? []).map((center) => ({
      value: center.id,
      label: localName(center, this.language.language()),
    })),
  );
  /** The chosen center's saved configuration; null until it is read. */
  protected readonly config = signal<CenterConfig | null>(null);
  private readonly centerCard = viewChild(CenterSettingsCard);
  private readonly doctorCard = viewChild(DoctorHoursCard);
  private readonly dirty = computed(
    () => !!this.centerCard()?.dirty() || !!this.doctorCard()?.dirty(),
  );

  constructor() {
    this.picker.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => this.choose(id));
    this.loadCenters();
  }

  /** For the route's leave guard: asks when there are unsaved changes. */
  canLeave(): Observable<boolean> {
    return confirmLeave(this.confirm, this.dirty());
  }

  protected loadCenters(): void {
    this.failed.set(false);
    this.source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (centers) => {
        this.centers.set(centers);
        if (centers.length === 1) {
          this.picker.setValue(centers[0].id);
        }
      },
      error: () => this.failed.set(true),
    });
  }

  /** The tab is closed or reloaded: only the browser's own question is possible. */
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) {
      event.preventDefault();
    }
  }

  private choose(id: string): void {
    this.canLeave()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((leave) => {
        if (leave) {
          this.config.set(null);
          this.centerId.set(id);
        } else {
          this.picker.setValue(this.centerId(), { emitEvent: false });
        }
      });
  }
}
