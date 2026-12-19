import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { ToastService } from '../toast/toast.service';
import { FormErrorsService } from './form-errors.service';
import { STALE_KEY, WriteErrors } from './write-errors';

function fail(status: number, body: object | null = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

describe('WriteErrors', () => {
  let errors: WriteErrors;
  let toasts: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: { errors: { center: { 'has-active-doctors': 'فيه أطباء' } } } },
          translocoConfig: { availableLangs: ['ar'], defaultLang: 'ar' },
          preloadLangs: true,
        }),
      ],
      providers: [provideZonelessChangeDetection()],
    });
    errors = TestBed.inject(WriteErrors);
    toasts = TestBed.inject(ToastService);
  });

  it('412: stale, with the "changed by someone else" toast', () => {
    const result = errors.handle(fail(412, { code: 'common.precondition-failed' }));
    expect(result.stale).toBeTrue();
    expect(toasts.toasts()[0].messageKey).toBe(STALE_KEY);
  });

  it('maps a code to errors.<code>; inline leaves the toast to the caller', () => {
    const result = errors.handle(fail(422, { code: 'center.has-active-doctors' }), {
      inline: true,
    });
    expect(result.message).toBe('فيه أطباء');
    expect(toasts.toasts().length).toBe(0);
  });

  it("falls back to the server's text for a code without a translation", () => {
    errors.handle(fail(422, { code: 'center.unknown', detail: 'Server says no' }));
    expect(toasts.toasts()[0].text).toBe('Server says no');
  });

  it('puts a code listed in codeFields on that field', () => {
    const result = errors.handle(fail(409, { code: 'center.duplicate-name', detail: 'dup' }), {
      codeFields: { 'center.duplicate-name': 'nameEn' },
    });
    expect(result.onField).toBeTrue();
    expect(TestBed.inject(FormErrorsService).errors()['nameEn']).toBe('dup');
  });
});
