import { Injectable } from '@angular/core';

import { PatientSearchRequest } from '../patients.models';
import { ProvisionalPrefill } from './register.models';

/**
 * Passes patient data between the patients page and the register page in memory only: never in
 * the URL, router state (kept in browser history) or browser storage (LLD-PAT-90 privacy). A page
 * reload drops it on purpose.
 */
@Injectable({ providedIn: 'root' })
export class RegisterHandoff {
  private prefill: ProvisionalPrefill | null = null;
  private search: PatientSearchRequest | null = null;

  /** The Provisional row the receptionist opened. */
  givePrefill(prefill: ProvisionalPrefill): void {
    this.prefill = prefill;
  }

  /** The prefill for this Provisional, once; null when there is none (e.g. after a reload). */
  takePrefill(id: string): ProvisionalPrefill | null {
    const prefill = this.prefill?.id === id ? this.prefill : null;
    this.prefill = null;
    return prefill;
  }

  /** A search for the patients page to run when it opens (e.g. "Open" on the duplicate card). */
  giveSearch(search: PatientSearchRequest): void {
    this.search = search;
  }

  takeSearch(): PatientSearchRequest | null {
    const search = this.search;
    this.search = null;
    return search;
  }
}
