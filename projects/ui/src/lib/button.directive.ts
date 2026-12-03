import { Directive } from '@angular/core';

/** Base Clingrove button style. Uses logical (start/end) spacing only, so it works in RTL and LTR. */
@Directive({
  selector: 'button[clgButton], a[clgButton]',
  host: {
    class:
      'inline-flex items-center gap-2 rounded-md border border-teal-700 px-4 py-2 text-sm ' +
      'font-medium text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-700',
  },
})
export class ClgButton {}
