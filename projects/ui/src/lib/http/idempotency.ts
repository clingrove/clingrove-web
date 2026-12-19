import { HttpErrorResponse } from '@angular/common/http';

import { problemDetailsOf } from './problem-details';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

/**
 * True when the server may not have finished the request (network failure, 5xx, or
 * `common.conflict`: the same key is still in flight), so a retry must reuse its key.
 */
export function isRetryableWrite(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse)) {
    return true;
  }
  return (
    error.status === 0 || error.status >= 500 || problemDetailsOf(error).code === 'common.conflict'
  );
}

/**
 * Idempotency-Keys of a form's creates, one per scope (e.g. a catalog code). A retry of the same
 * request reuses its key; after an answer (saved, or refused) the next try gets a new key, since
 * the same key with another body would be `common.idempotency-conflict`.
 */
export class IdempotencyKeys {
  private readonly keys = new Map<string, string>();

  key(scope = ''): string {
    let key = this.keys.get(scope);
    if (!key) {
      key = crypto.randomUUID();
      this.keys.set(scope, key);
    }
    return key;
  }

  /** Call when the request ended; pass the error when it failed. */
  settle(scope = '', error?: unknown): void {
    if (error === undefined || !isRetryableWrite(error)) {
      this.keys.delete(scope);
    }
  }
}
