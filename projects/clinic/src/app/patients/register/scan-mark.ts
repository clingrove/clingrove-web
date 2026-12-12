import { Directive, computed, inject, input } from '@angular/core';

import { IdCardFieldKey } from '../../scan/scan-api';
import { RegisterStore } from './register.store';

/**
 * Highlights a form field the ID scan read with low confidence (< 0.8), until it is edited:
 * `<clg-input appScanMark="nameAr" …>`.
 */
@Directive({
  selector: '[appScanMark]',
  host: {
    '[class.rounded-md]': 'low()',
    '[class.ring-2]': 'low()',
    '[class.ring-gold-500]': 'low()',
    '[class.ring-offset-2]': 'low()',
    '[attr.data-scan-low]': 'low() ? "" : null',
  },
})
export class ScanMark {
  private readonly store = inject(RegisterStore);
  readonly appScanMark = input.required<IdCardFieldKey>();
  protected readonly low = computed(() => this.store.lowConfidence().has(this.appScanMark()));
}
