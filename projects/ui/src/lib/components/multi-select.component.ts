import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Dir } from '@angular/cdk/bidi';
import { CdkListbox, CdkOption } from '@angular/cdk/listbox';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

export interface ClgMultiSelectOption {
  value: string;
  /** Ready label, e.g. a record name from the server. */
  label: string;
}

export interface ClgMultiSelectGroup {
  /** Ready heading; left out for options that need none. */
  label?: string;
  options: readonly ClgMultiSelectOption[];
}

/** Under the button, aligned to its start edge (left in English, right in Arabic), else above. */
const POSITIONS: ConnectedPosition[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
];

const BUTTON =
  'flex min-w-0 items-center justify-between gap-2 rounded-md px-3 py-2 text-start text-sm dense:min-h-0 dense:py-1.5';
const STACKED_BUTTON =
  'min-h-10 w-full border focus-visible:outline-2 focus-visible:outline-forest-700 disabled:bg-ink-100 disabled:text-ink-600';
const INLINE_BUTTON =
  '-my-px min-h-10 flex-1 cursor-pointer ps-2 font-medium outline-none disabled:cursor-default disabled:text-ink-600';
const INLINE_BOX =
  'flex items-center rounded-md border transition-colors motion-reduce:transition-none hover:border-forest-700 has-disabled:bg-ink-100 has-disabled:hover:border-ink-400 has-focus-visible:outline-2 has-focus-visible:outline-forest-700';
/** A part of a bar of filters: the bar draws the border, so the focus ring is inside. */
const JOINED_BOX =
  'flex h-full items-center transition-colors motion-reduce:transition-none hover:bg-forest-50 has-disabled:bg-ink-100 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-forest-700';

let nextId = 0;

/**
 * A button that opens a list to tick several options, with "Select all" on top. The button reads
 * `allKey` ("All doctors") or "2 of 5", and turns green while not everything is ticked. Every tick
 * is emitted at once; there is no Apply button. With `inline`, for a toolbar: the label is in the
 * box, before the value. With `joined`, the same without a border of its own: a part of a bar that
 * holds several filters.
 *
 * Keyboard: the arrows, Home, End and typing move in the list; Space or Enter ticks; Ctrl+A ticks
 * all; Tab goes between "Select all" and the list; Escape closes and returns to the button.
 */
@Component({
  selector: 'clg-multi-select',
  imports: [
    CdkConnectedOverlay,
    CdkListbox,
    CdkOption,
    CdkOverlayOrigin,
    CdkTrapFocus,
    Dir,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <!-- Dir: the list opens in the current direction, also after a language switch. -->
    <div
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      [class]="boxClasses()"
      [attr.data-filtered]="filtered() ? '' : null"
      [dir]="language.direction()"
    >
      <label
        [class]="
          inside()
            ? 'shrink-0 cursor-pointer py-2 ps-3 text-sm text-ink-600 dense:py-1.5'
            : 'text-sm font-medium text-ink-700'
        "
        [id]="id + '-label'"
        [for]="id"
      >
        {{ labelKey() | transloco }}
      </label>
      <button
        type="button"
        [class]="buttonClasses()"
        data-testid="multi-select-button"
        aria-haspopup="dialog"
        [id]="id"
        [disabled]="values().length === 0"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="open() ? id + '-panel' : null"
        [attr.aria-labelledby]="id + '-label ' + id + '-text'"
        (click)="open.set(true)"
      >
        <span class="truncate" [id]="id + '-text'">
          @if (all()) {
            {{ allKey() | transloco }}
          } @else {
            {{
              'common.multiSelect.count'
                | transloco: { selected: selected().length, total: values().length }
            }}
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
          class="flex max-h-80 w-72 max-w-[calc(100vw-2rem)] flex-col rounded-lg border border-ink-200 bg-surface shadow-lg"
          role="dialog"
          aria-modal="true"
          data-testid="multi-select-panel"
          [id]="id + '-panel'"
          [attr.aria-labelledby]="id + '-label'"
        >
          <label
            class="flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-t-lg dense:min-h-0 border-b border-ink-200 px-3 py-2 text-sm font-semibold text-ink-900 hover:bg-forest-50 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-forest-700"
          >
            <input
              type="checkbox"
              class="size-4 shrink-0 accent-forest-700 focus-visible:outline-none"
              data-testid="multi-select-all"
              [checked]="all()"
              [indeterminate]="!all() && selected().length > 0"
              (change)="toggleAll($event)"
              (keydown.arrowdown)="$event.preventDefault(); list.focus()"
            />
            <span>{{ 'common.multiSelect.selectAll' | transloco }}</span>
          </label>
          <div
            cdkListbox
            #list="cdkListbox"
            cdkListboxMultiple
            class="min-h-0 overflow-y-auto p-1.5 outline-none"
            data-testid="multi-select-list"
            [attr.aria-labelledby]="id + '-label'"
            [cdkListboxValue]="selected()"
            (cdkListboxValueChange)="emit($event.value)"
          >
            @for (group of groups(); track $index) {
              <div
                [attr.role]="group.label ? 'group' : null"
                [attr.aria-labelledby]="group.label ? id + '-group-' + $index : null"
              >
                @if (group.label) {
                  <p
                    class="px-3 pt-2 pb-1 text-xs font-semibold text-ink-600"
                    role="presentation"
                    data-testid="multi-select-group"
                    [id]="id + '-group-' + $index"
                  >
                    {{ group.label }}
                  </p>
                }
                @for (option of group.options; track option.value) {
                  <div
                    #item="cdkOption"
                    class="flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-3 py-2 dense:min-h-0 text-sm text-ink-800 outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700"
                    data-testid="multi-select-option"
                    [cdkOption]="option.value"
                    [cdkOptionTypeaheadLabel]="option.label"
                    [attr.data-value]="option.value"
                  >
                    <span
                      class="flex size-4 shrink-0 items-center justify-center rounded-sm border"
                      [class]="
                        item.isSelected()
                          ? 'border-forest-700 bg-forest-700 text-paper'
                          : 'border-ink-400'
                      "
                      aria-hidden="true"
                    >
                      @if (item.isSelected()) {
                        <svg class="size-3" viewBox="0 0 12 12" fill="none" stroke="currentColor">
                          <path d="m2.5 6.5 2.5 2.5 4.5-5.5" stroke-width="2" />
                        </svg>
                      }
                    </span>
                    <span class="min-w-0">{{ option.label }}</span>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      </ng-template>
    </div>
  `,
})
export class ClgMultiSelect {
  protected readonly language = inject(LanguageService);

  readonly labelKey = input.required<string>();
  /** Text of the button when every option is ticked. */
  readonly allKey = input.required<string>();
  readonly groups = input.required<readonly ClgMultiSelectGroup[]>();
  /** The ticked values; values without an option are ignored. */
  readonly value = input.required<readonly string[]>();
  /** The ticked values after a change, in the order of the options. */
  readonly valueChange = output<string[]>();
  /** The label inside the box, for a toolbar. */
  readonly inline = input(false, { transform: booleanAttribute });
  /** The label inside, without a border: a part of a bar of filters. */
  readonly joined = input(false, { transform: booleanAttribute });
  protected readonly inside = computed(() => this.inline() || this.joined());

  protected readonly id = `clg-multi-select-${nextId++}`;
  protected readonly positions = POSITIONS;
  protected readonly open = signal(false);
  protected readonly values = computed(() =>
    this.groups().flatMap((group) => group.options.map((option) => option.value)),
  );
  protected readonly selected = computed(() => {
    const ticked = new Set(this.value());
    return this.values().filter((value) => ticked.has(value));
  });
  protected readonly all = computed(() => this.selected().length === this.values().length);
  protected readonly filtered = computed(() => !this.all());

  /** Not everything is ticked: the box is green, next to the count that says so. */
  private readonly tone = computed(() =>
    this.filtered() ? 'border-forest-700 bg-forest-50' : 'border-ink-400 bg-surface',
  );
  /** The border is on the box when the label is in it, else on the button. */
  protected readonly boxClasses = computed(() =>
    this.joined()
      ? `${JOINED_BOX} ${this.filtered() ? 'bg-forest-50' : 'bg-surface'}`
      : this.inline()
        ? `${INLINE_BOX} ${this.tone()}`
        : 'flex flex-col gap-1',
  );
  protected readonly buttonClasses = computed(() =>
    [
      BUTTON,
      this.inside() ? INLINE_BUTTON : `${STACKED_BUTTON} ${this.tone()}`,
      this.filtered() ? 'font-semibold text-forest-800' : 'text-ink-900',
    ].join(' '),
  );

  protected toggleAll(event: Event): void {
    this.emit((event.target as HTMLInputElement).checked ? this.values() : []);
  }

  protected emit(ticked: readonly string[]): void {
    this.valueChange.emit(this.values().filter((value) => ticked.includes(value)));
  }
}
