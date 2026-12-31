import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Dir } from '@angular/cdk/bidi';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

import { DoctorTree } from './doctor-tree';
import { ScheduleStore } from './schedule.store';

/** Under the box, from its end edge (it is at the end of the toolbar); above when there is no room. */
const POSITIONS: ConnectedPosition[] = [
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
];

let nextId = 0;

/**
 * Whose columns the calendar shows, as one box in the toolbar: "Doctors: all doctors" or "4 of 6".
 * It opens the list of the specialties with their doctors to tick. Every tick applies at once;
 * Escape or a press outside closes it.
 */
@Component({
  selector: 'clg-doctor-filter',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, CdkTrapFocus, Dir, DoctorTree, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', 'data-testid': 'doctor-filter' },
  template: `
    <div
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      class="flex items-center rounded-md border transition-colors hover:border-forest-700 has-disabled:bg-ink-100 has-disabled:hover:border-ink-400 has-focus-visible:outline-2 has-focus-visible:outline-forest-700 motion-reduce:transition-none"
      [class]="narrowed() ? 'border-ink-800 bg-ink-50' : 'border-ink-400 bg-surface'"
      [dir]="language.direction()"
    >
      <label
        class="shrink-0 cursor-pointer py-2 ps-3 text-sm text-ink-600"
        [id]="id + '-label'"
        [for]="id"
      >
        {{ 'scheduler.schedule.doctors.label' | transloco }}
      </label>
      <button
        type="button"
        class="-my-px flex min-h-10 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-md py-2 ps-2 pe-3 text-start text-sm text-ink-900 outline-none disabled:cursor-default disabled:text-ink-600"
        data-testid="doctor-filter-button"
        aria-haspopup="dialog"
        [class]="narrowed() ? 'font-bold' : 'font-medium'"
        [id]="id"
        [disabled]="total() === 0 || store.moving()"
        [attr.aria-expanded]="open()"
        [attr.aria-labelledby]="id + '-label ' + id + '-text'"
        (click)="open.set(true)"
      >
        <span class="truncate" [id]="id + '-text'">
          @if (narrowed()) {
            {{ 'common.multiSelect.count' | transloco: { selected: ticked(), total: total() } }}
          } @else {
            {{ 'scheduler.schedule.doctors.all' | transloco }}
          }
        </span>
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
    </div>
    <ng-template
      cdkConnectedOverlay
      cdkConnectedOverlayHasBackdrop
      cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
      cdkConnectedOverlayPush
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      (backdropClick)="open.set(false)"
      (detach)="open.set(false)"
    >
      <div
        cdkTrapFocus
        cdkTrapFocusAutoCapture
        class="flex max-h-[min(30rem,70vh)] w-80 max-w-[calc(100vw-2rem)] flex-col rounded-lg border border-ink-200 bg-paper p-3 shadow-lg"
        role="dialog"
        aria-modal="true"
        data-testid="doctor-filter-panel"
        [attr.aria-labelledby]="id + '-label'"
        [dir]="language.direction()"
      >
        <clg-doctor-tree class="min-h-0 flex-1" />
      </div>
    </ng-template>
  `,
})
export class DoctorFilter {
  protected readonly store = inject(ScheduleStore);
  protected readonly language = inject(LanguageService);

  protected readonly id = `clg-doctor-filter-${nextId++}`;
  protected readonly positions = POSITIONS;
  protected readonly open = signal(false);

  /** Every doctor of the center, whatever is ticked. */
  protected readonly total = computed(() =>
    (this.store.specialties() ?? []).reduce((sum, { doctors }) => sum + doctors.length, 0),
  );
  protected readonly ticked = computed(() => this.store.selectedDoctorIds().length);
  protected readonly narrowed = computed(() => this.ticked() < this.total());
}
