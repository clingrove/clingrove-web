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
      <ol class="flex flex-wrap gap-2" role="tablist">
        @for (step of steps; track $index; let i = $index) {
          <li class="flex items-center gap-2">
            <button
              type="button"
              role="tab"
              class="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm"
              data-testid="step-header"
              [class.bg-teal-700]="selectedIndex === i"
              [class.text-white]="selectedIndex === i"
              [class.text-slate-600]="selectedIndex !== i"
              [class.hover:bg-slate-100]="selectedIndex !== i"
              [attr.aria-selected]="selectedIndex === i"
              [attr.aria-current]="selectedIndex === i ? 'step' : null"
              (click)="step.select()"
            >
              <span
                class="inline-flex size-6 items-center justify-center rounded-full border text-xs font-semibold"
                [class.border-white]="selectedIndex === i"
                [class.border-teal-700]="selectedIndex !== i && step.completed"
                [class.bg-teal-50]="selectedIndex !== i && step.completed"
                [class.border-slate-300]="selectedIndex !== i && !step.completed"
              >
                {{ step.completed && selectedIndex !== i ? '✓' : i + 1 }}
              </span>
              <span>{{ step.label }}</span>
            </button>
            @if (i < steps.length - 1) {
              <span class="text-slate-300" aria-hidden="true">—</span>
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
