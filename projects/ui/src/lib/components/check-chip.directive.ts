import { Directive, booleanAttribute, input } from '@angular/core';

const CHIP =
  'flex min-h-10 dense:min-h-9 cursor-pointer items-center gap-2 rounded-md border border-ink-200 bg-surface px-3 py-1.5 text-sm text-ink-800 transition-colors ' +
  'hover:border-forest-300 hover:bg-forest-50 has-checked:border-forest-700 has-checked:bg-forest-50 has-checked:text-forest-800 ' +
  'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700 ' +
  '[&>input]:size-4 [&>input]:shrink-0 [&>input]:accent-forest-700 [&>input]:focus-visible:outline-none';

/** The input covers its part unseen, so the whole part is still pressed as the input. */
const JOINED =
  'relative flex min-h-10 dense:min-h-9 cursor-pointer items-center justify-center border border-ink-400 bg-surface px-4 py-1.5 text-sm font-medium text-ink-800 transition-colors motion-reduce:transition-none ' +
  'not-first:-ms-px first:rounded-s-md last:rounded-e-md hover:bg-forest-50 ' +
  'has-checked:z-10 has-checked:border-forest-700 has-checked:bg-forest-700 has-checked:font-semibold has-checked:text-white forced-colors:has-checked:underline ' +
  'has-focus-visible:z-20 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700 ' +
  '[&>input]:absolute [&>input]:inset-0 [&>input]:size-full [&>input]:cursor-pointer [&>input]:opacity-0';

/**
 * A checkbox shown as a selectable chip: `<label clgCheckChip><input type="checkbox" ...>
 * <span>Text</span></label>`. The whole chip is the click target; checked turns it green and
 * keyboard focus rings the whole chip. The input keeps its own bindings and test ids.
 *
 * With `joined`, radios side by side in one flex parent look like one switch, without circles.
 */
@Directive({
  selector: 'label[clgCheckChip]',
  host: { '[class]': 'joined() ? joinedClasses : chipClasses' },
})
export class ClgCheckChip {
  readonly joined = input(false, { transform: booleanAttribute });
  protected readonly chipClasses = CHIP;
  protected readonly joinedClasses = JOINED;
}
