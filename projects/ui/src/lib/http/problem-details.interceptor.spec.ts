import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ToastService } from '../toast/toast.service';
import { FormErrorsService } from './form-errors.service';
import {
  NETWORK_ERROR_KEY,
  SERVER_ERROR_KEY,
  SKIP_ERROR_TOAST,
  problemDetailsInterceptor,
} from './problem-details.interceptor';

describe('problemDetailsInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let toasts: ToastService;
  let formErrors: FormErrorsService;
  let failed: unknown;

  const problem = (status: number, extra: object = {}) => ({
    type: 'https://errors.clingrove/x',
    status,
    code: 'x.problem',
    title: 'العنوان',
    correlationId: 'corr-1',
    ...extra,
  });

  function send(method: 'GET' | 'POST', url = '/api/x', context?: HttpContext) {
    failed = undefined;
    http.request(method, url, { body: {}, context }).subscribe({ error: (e) => (failed = e) });
    return backend.expectOne(url);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    toasts = TestBed.inject(ToastService);
    formErrors = TestBed.inject(FormErrorsService);
  });

  afterEach(() => {
    backend.verify();
    toasts.clear();
  });

  it('400 with field errors: exposes them for forms, no toast, rethrows', () => {
    send('POST').flush(
      problem(400, {
        code: 'common.validation-failed',
        errors: [
          { field: 'name', code: 'not-blank', message: 'الاسم مطلوب' },
          { field: 'email', code: 'email' },
        ],
      }),
      { status: 400, statusText: 'Bad Request' },
    );
    expect(formErrors.errors()).toEqual({ name: 'الاسم مطلوب', email: 'email' });
    expect(formErrors.errorFor('name')()).toBe('الاسم مطلوب');
    expect(toasts.toasts().length).toBe(0);
    expect(failed).toBeDefined();
  });

  it('clears old field errors when a new write starts', () => {
    formErrors.set([{ field: 'name', message: 'old' }]);
    send('POST').flush({});
    expect(formErrors.hasErrors()).toBeFalse();
  });

  for (const status of [400, 403, 404, 409, 412, 422]) {
    it(`${status}: toasts the server's detail`, () => {
      send('GET').flush(problem(status, { detail: 'نص الخادم' }), {
        status,
        statusText: 'x',
      });
      const [toast] = toasts.toasts();
      expect(toast.kind).toBe('error');
      expect(toast.text).toBe('نص الخادم');
      expect(toast.correlationId).toBeUndefined();
      expect(failed).toBeDefined();
    });
  }

  it('4xx without detail: toasts the localized title', () => {
    send('GET').flush(problem(404), { status: 404, statusText: 'Not Found' });
    expect(toasts.toasts()[0].text).toBe('العنوان');
  });

  it('4xx without any server text: generic message, never an invented one', () => {
    send('GET').flush('<html>bad gateway page</html>', { status: 404, statusText: 'x' });
    expect(toasts.toasts()[0].text).toBeUndefined();
    expect(toasts.toasts()[0].messageKey).toBe(SERVER_ERROR_KEY);
  });

  it('401: shows nothing (the login session handles it)', () => {
    send('GET').flush(problem(401), { status: 401, statusText: 'Unauthorized' });
    expect(toasts.toasts().length).toBe(0);
    expect(failed).toBeDefined();
  });

  for (const status of [500, 502, 503]) {
    it(`${status}: generic message with the correlationId`, () => {
      send('GET').flush(problem(status, { detail: 'stack trace?' }), {
        status,
        statusText: 'x',
      });
      const [toast] = toasts.toasts();
      expect(toast.messageKey).toBe(SERVER_ERROR_KEY);
      expect(toast.text).toBeUndefined();
      expect(toast.correlationId).toBe('corr-1');
    });
  }

  it('5xx without a body: takes the correlationId from the X-Correlation-Id header', () => {
    send('GET').flush(null, {
      status: 500,
      statusText: 'x',
      headers: { 'X-Correlation-Id': 'corr-header' },
    });
    expect(toasts.toasts()[0].correlationId).toBe('corr-header');
  });

  it('network error: generic network message', () => {
    send('GET').error(new ProgressEvent('error'), { status: 0 });
    expect(toasts.toasts()[0].messageKey).toBe(NETWORK_ERROR_KEY);
    expect(failed).toBeDefined();
  });

  it('skips the toast when the caller asks', () => {
    send('GET', '/api/x', new HttpContext().set(SKIP_ERROR_TOAST, true)).flush(problem(500), {
      status: 500,
      statusText: 'x',
    });
    expect(toasts.toasts().length).toBe(0);
  });

  it('ignores calls outside /api/', () => {
    send('GET', '/assets/i18n/ar.json').flush(null, { status: 404, statusText: 'x' });
    expect(toasts.toasts().length).toBe(0);
    expect(failed).toBeDefined();
  });
});
