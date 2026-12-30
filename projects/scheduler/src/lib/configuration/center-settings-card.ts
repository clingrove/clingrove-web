import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  CLG_MENU_ICONS,
  ClgButton,
  ClgEmptyState,
  ClgSectionCard,
  FormErrorsService,
  ToastService,
  WriteErrors,
} from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Subscription } from 'rxjs';

import { SchedulerApi } from '../data/scheduler-api';
import { CenterConfig } from '../data/scheduler.models';
import { CenterDraft, checkDraft, contentOf, toDraft } from './center-settings';
import { SaveBar, SaveProblem, saveProblemOf } from './save-bar';
import { SlotPicker } from './slot-picker';
import { WeekEditor } from './week-editor';
import { DayDraft, closedWeek, toDays } from './week-hours';

/** "Center settings": default slot length, open days and hours of one center. */
@Component({
  selector: 'clg-center-settings-card',
  imports: [
    ClgAlert,
    ClgButton,
    ClgEmptyState,
    ClgSectionCard,
    SaveBar,
    SlotPicker,
    WeekEditor,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <clg-section-card titleKey="scheduler.configuration.center.title">
      @if (loading()) {
        <div class="flex flex-col gap-4" aria-hidden="true" data-testid="settings-skeleton">
          <div
            class="h-9 w-72 max-w-full animate-pulse rounded-md bg-ink-100 motion-reduce:animate-none"
          ></div>
          @for (row of skeletonRows; track row) {
            <div class="h-14 animate-pulse rounded-md bg-ink-100 motion-reduce:animate-none"></div>
          }
        </div>
        <p class="sr-only" role="status">{{ 'common.loading' | transloco }}</p>
      } @else if (loadFailed()) {
        <clg-alert data-testid="load-error">
          {{ 'scheduler.configuration.loadFailed' | transloco }}
        </clg-alert>
        <div>
          <button clgButton type="button" data-testid="retry" (click)="load()">
            {{ 'scheduler.configuration.retry' | transloco }}
          </button>
        </div>
      }
      @if (draft(); as form) {
        <div class="flex flex-col gap-8" [attr.inert]="saving() ? '' : null">
          <clg-slot-picker
            labelKey="scheduler.configuration.center.slot"
            hintKey="scheduler.configuration.center.slotHint"
            [value]="form.slotMinutes"
            [error]="slotMessage()"
            (picked)="setSlot($event)"
          />
          @if (form.days; as days) {
            <clg-week-editor
              textsKey="scheduler.configuration.center"
              [days]="days"
              [errors]="errors()"
              (daysChange)="setDays($event)"
            />
          } @else {
            <clg-empty-state
              data-testid="hours-not-set"
              titleKey="scheduler.configuration.notSet.title"
              messageKey="scheduler.configuration.notSet.message"
            >
              <span
                clgEmptyStateIcon
                class="mb-1 flex size-12 items-center justify-center rounded-full bg-forest-50 text-forest-700"
              >
                <svg
                  class="size-6 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path [attr.d]="scheduleIcon" />
                </svg>
              </span>
              <button
                clgButton
                type="button"
                variant="accent"
                class="mt-2"
                data-testid="set-hours"
                (click)="setHours()"
              >
                {{ 'scheduler.configuration.notSet.action' | transloco }}
              </button>
            </clg-empty-state>
          }
        </div>

        <clg-save-bar
          saveKey="scheduler.configuration.center.save"
          [problem]="problem()"
          [dirty]="dirty()"
          [saving]="saving()"
          (save)="save()"
          (reload)="load()"
        />
      }
    </clg-section-card>
  `,
})
export class CenterSettingsCard {
  private readonly api = inject(SchedulerApi);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly toasts = inject(ToastService);
  private readonly writeErrors = inject(WriteErrors);
  private readonly formErrors = inject(FormErrorsService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly centerId = input.required<string>();

  /** The configuration as the server has it, after every load and save. */
  readonly loaded = output<CenterConfig>();

  protected readonly scheduleIcon = CLG_MENU_ICONS['schedule'];
  protected readonly skeletonRows = [0, 1, 2, 3, 4, 5, 6];

  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly saving = signal(false);
  protected readonly problem = signal<SaveProblem | null>(null);
  protected readonly draft = signal<CenterDraft | null>(null);
  /** The configuration as the server has it. */
  private readonly saved = signal<{ version: number; content: string } | null>(null);

  /** Messages show from the first Save on, then follow every change. */
  private readonly checked = signal(false);
  protected readonly errors = computed(() => {
    const draft = this.draft();
    return this.checked() && draft ? checkDraft(draft) : null;
  });

  /** The form's own message, else the server's for this field. */
  protected readonly slotMessage = computed(() => {
    this.language.language();
    const error = this.errors()?.slot;
    return error
      ? this.transloco.translate(error.key)
      : (this.formErrors.errors()['defaultSlotMinutes'] ?? null);
  });

  readonly dirty = computed(() => {
    const draft = this.draft();
    return draft !== null && contentOf(draft) !== this.saved()?.content;
  });

  /** The running load or save; a new one replaces it. */
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.centerId();
      untracked(() => this.load());
    });
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      this.formErrors.clear();
    });
  }

  /** Reads the center again; what was entered is dropped. */
  load(): void {
    this.request?.unsubscribe();
    this.formErrors.clear();
    this.draft.set(null);
    this.saved.set(null);
    this.problem.set(null);
    this.saving.set(false);
    this.loadFailed.set(false);
    this.loading.set(true);
    this.request = this.api.centerConfig(this.centerId()).subscribe({
      next: (config) => {
        this.loading.set(false);
        this.show(config);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      },
    });
  }

  protected save(): void {
    const draft = this.draft();
    const saved = this.saved();
    if (!draft || !saved || this.saving()) {
      return;
    }
    this.problem.set(null);
    this.formErrors.clear();
    this.checked.set(true);
    if (draft.slotMinutes === null || checkDraft(draft).any) {
      this.focus('[aria-invalid="true"]');
      return;
    }
    this.saving.set(true);
    this.request = this.api
      .saveCenterConfig({
        centerId: this.centerId(),
        defaultSlotMinutes: draft.slotMinutes,
        days: toDays(draft.days),
        version: saved.version,
      })
      .subscribe({
        next: (config) => {
          this.saving.set(false);
          this.show(config);
          this.toasts.success('scheduler.configuration.saved');
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.problem.set(saveProblemOf(error, this.writeErrors));
        },
      });
  }

  protected setSlot(slotMinutes: number | 'default'): void {
    if (slotMinutes === 'default') {
      return;
    }
    this.formErrors.clear('defaultSlotMinutes');
    this.draft.update((draft) => draft && { ...draft, slotMinutes });
  }

  protected setHours(): void {
    this.setDays(closedWeek());
    this.focus('[data-testid="day-open"]');
  }

  protected setDays(days: DayDraft[]): void {
    this.draft.update((draft) => draft && { ...draft, days });
  }

  private show(config: CenterConfig): void {
    const draft = toDraft(config);
    this.saved.set({ version: config.version, content: contentOf(draft) });
    this.checked.set(false);
    this.draft.set(draft);
    this.loaded.emit(config);
  }

  /** Focuses the first match, or the first field of a group, once the change is on the page. */
  private focus(selector: string): void {
    afterNextRender(
      () => {
        const match = this.host.nativeElement.querySelector<HTMLElement>(selector);
        const group = match?.getAttribute('role') === 'radiogroup';
        (group ? match?.querySelector('input') : match)?.focus();
      },
      { injector: this.injector },
    );
  }
}
