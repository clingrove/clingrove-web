import { HttpErrorResponse } from '@angular/common/http';

import { IdempotencyKeys, isRetryableWrite } from './idempotency';

function fail(status: number, code?: string): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: code ? { code } : null });
}

describe('IdempotencyKeys', () => {
  it('keeps the key for a retry after a network error, a 5xx or common.conflict', () => {
    const keys = new IdempotencyKeys();
    const key = keys.key();
    keys.settle('', fail(0));
    keys.settle('', fail(503));
    keys.settle('', fail(409, 'common.conflict'));
    expect(keys.key()).toBe(key);
  });

  it('starts a new key after a refusal or a success', () => {
    const keys = new IdempotencyKeys();
    const first = keys.key();
    keys.settle('', fail(409, 'specialty.duplicate'));
    const second = keys.key();
    expect(second).not.toBe(first);
    keys.settle();
    expect(keys.key()).not.toBe(second);
  });

  it('keeps one key per scope', () => {
    const keys = new IdempotencyKeys();
    expect(keys.key('A')).not.toBe(keys.key('B'));
    expect(keys.key('A')).toBe(keys.key('A'));
  });

  it('treats a 4xx without common.conflict as answered', () => {
    expect(isRetryableWrite(fail(422, 'center.has-active-doctors'))).toBeFalse();
    expect(isRetryableWrite(fail(502))).toBeTrue();
  });
});
