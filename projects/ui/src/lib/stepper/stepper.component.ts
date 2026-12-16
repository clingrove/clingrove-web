import { CdkStepper } from '@angular/cdk/stepper';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * CDK stepper with the Clingrove look: numbered step headers (logical spacing, works in RTL and
 * LTR) and the selected step's content. Use `<cdk-step [label]="...">` children (label already
 * translated) and drive it with next()/previous() or cdkStepperNext / cdkStepperPrevious.
 */
@Component({
  selector: 'clg-stepper',
  imports: [NgTemplateOutlet],
  providers: [{ provide: CdkStepper, useExisting: ClgStepper }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-6">
      <ol
        class="flex items-center gap-2 overflow-x-auto rounded-lg border border-ink-200 bg-surface p-2 shadow-sm"
        role="tablist"
      >
        @for (step of steps; track $index; let i = $index; let last = $last) {
          @let current = selectedIndex === i;
          @let done = step.completed && !current;
          <li class="flex shrink-0 items-center gap-2" role="presentation" [class.flex-1]="!last">
            <button
              type="button"
              role="tab"
              class="flex shrink-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm whitespace-nowrap transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-forest-700"
              data-testid="step-header"
              [class.font-semibold]="current"
              [class.font-medium]="!current"
              [class.text-forest-700]="current || done"
              [class.text-ink-600]="!current && !done"
              [attr.aria-selected]="current"
              [attr.aria-current]="current ? 'step' : null"
              (click)="step.select()"
            >
              <span
                class="inline-flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold"
                [class.border-forest-700]="current || done"
                [class.bg-forest-700]="current"
                [class.text-paper]="current"
                [class.bg-forest-50]="done"
                [class.border-ink-400]="!current && !done"
                [class.bg-surface]="!current && !done"
              >
                {{ done ? '✓' : i + 1 }}
              </span>
              <span>{{ step.label }}</span>
            </button>
            @if (!last) {
              <span
                class="h-0.5 min-w-4 flex-1 rounded-full"
                [class.bg-forest-700]="step.completed"
                [class.bg-ink-200]="!step.completed"
                aria-hidden="true"
              ></span>
            }
          </li>
        }
      </ol>
      <div role="tabpanel">
        <ng-container [ngTemplateOutlet]="selected?.content ?? null" />
      </div>
    </div>
  `,
})
export class ClgStepper extends CdkStepper {}
