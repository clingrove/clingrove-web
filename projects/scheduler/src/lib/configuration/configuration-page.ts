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
import { Observable, of } from 'rxjs';

import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { CenterSettingsCard } from './center-settings-card';
import { ClosedDatesCard } from './closed-dates-card';

/** Scheduling configuration: choose a center, then edit its settings and closed dates. */
@Component({
  selector: 'clg-scheduler-configuration-page',
  imports: [
    CenterSettingsCard,
    ClgAlert,
    ClgButton,
    ClgEmptyState,
    ClgPageHeader,
    ClgProgressBar,
    ClgSelect,
    ClosedDatesCard,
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
            <clg-center-settings-card [centerId]="id" />
            <clg-closed-dates-card [centerId]="id" [centers]="list" />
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
  private readonly card = viewChild(CenterSettingsCard);

  constructor() {
    this.picker.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => this.choose(id));
    this.loadCenters();
  }

  /** For the route's leave guard: asks when there are unsaved changes. */
  canLeave(): Observable<boolean> {
    return this.card()?.dirty()
      ? this.confirm.ask({
          titleKey: 'scheduler.configuration.leave.title',
          messageKey: 'scheduler.configuration.leave.message',
          confirmKey: 'scheduler.configuration.leave.confirm',
          danger: true,
        })
      : of(true);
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
    if (this.card()?.dirty()) {
      event.preventDefault();
    }
  }

  private choose(id: string): void {
    this.canLeave()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((leave) => {
        if (leave) {
          this.centerId.set(id);
        } else {
          this.picker.setValue(this.centerId(), { emitEvent: false });
        }
      });
  }
}
