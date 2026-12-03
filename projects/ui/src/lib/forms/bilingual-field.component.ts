import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';

import { ClgInput } from '../components/input.component';
import { ClgControlErrorPipe } from './control-error';

/**
 * One name in Arabic and English, side by side (LLD-TA-01 §14: "Forms show AR and EN name
 * fields side by side"). Each input has its own direction; the language names are shown in
 * their own script, like the language switch.
 */
@Component({
  selector: 'clg-bilingual-field',
  imports: [ClgInput, ReactiveFormsModule, ClgControlErrorPipe, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="flex flex-col gap-1">
      <legend class="mb-1 text-sm font-medium text-slate-700">{{ labelKey() | transloco }}</legend>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <span class="text-xs text-slate-500" lang="ar">عربي</span>
          <clg-input
            dir="rtl"
            lang="ar"
            data-testid="bilingual-ar"
            [field]="arField()"
            [formControl]="ar()"
            [error]="ar() | clgControlError"
          />
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-slate-500" lang="en">English</span>
          <clg-input
            dir="ltr"
            lang="en"
            data-testid="bilingual-en"
            [field]="enField()"
            [formControl]="en()"
            [error]="en() | clgControlError"
          />
        </div>
      </div>
    </fieldset>
  `,
})
export class ClgBilingualField {
  readonly labelKey = input.required<string>();
  readonly ar = input.required<FormControl<string>>();
  readonly en = input.required<FormControl<string>>();
  /** Server field paths of both values, for the server's field errors. */
  readonly arField = input<string>('');
  readonly enField = input<string>('');
}
