import { Directive } from '@angular/core';

/**
 * A checkbox shown as a selectable chip: `<label clgCheckChip><input type="checkbox" ...>
 * <span>Text</span></label>`. The whole chip is the click target; checked turns it green and
 * keyboard focus rings the whole chip. The input keeps its own bindings and test ids.
 */
@Directive({
  selector: 'label[clgCheckChip]',
  host: {
    class:
      'flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-ink-200 bg-surface px-3 py-1.5 text-sm text-ink-800 transition-colors ' +
      'hover:border-forest-300 hover:bg-forest-50 has-checked:border-forest-700 has-checked:bg-forest-50 has-checked:text-forest-800 ' +
      'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700 ' +
      '[&>input]:size-4 [&>input]:shrink-0 [&>input]:accent-forest-700 [&>input]:focus-visible:outline-none',
  },
})
export class ClgCheckChip {}
