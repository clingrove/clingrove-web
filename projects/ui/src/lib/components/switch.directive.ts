import { Directive } from '@angular/core';

/**
 * A checkbox shown as an on/off switch: `<input type="checkbox" clgSwitch ...>` inside a
 * label that names it. Off is a grey track (ink-400, 3.1:1 on white), on is forest; the knob
 * moves to the end edge in both directions. Keeps the input's bindings and test ids.
 */
@Directive({
  selector: 'input[type=checkbox][clgSwitch]',
  host: {
    role: 'switch',
    class:
      'relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-ink-400 transition-colors ' +
      'checked:bg-forest-700 hover:bg-ink-500 checked:hover:bg-forest-800 ' +
      "before:absolute before:start-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-white before:shadow-sm before:transition-transform before:content-[''] " +
      'checked:before:translate-x-5 rtl:checked:before:-translate-x-5 motion-reduce:transition-none motion-reduce:before:transition-none ' +
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700 ' +
      'disabled:cursor-not-allowed disabled:opacity-50',
  },
})
export class ClgSwitch {}
