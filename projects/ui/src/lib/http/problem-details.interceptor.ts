import { DOCUMENT } from '@angular/common';
import {
  HttpContextToken,
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { ToastService } from '../toast/toast.service';
import { isSameOriginApiUrl } from './api-url';
import { FormErrorsService } from './form-errors.service';
import { problemDetailsOf, problemMessage } from './problem-details';

/** Set to true on a request whose caller shows its own error, to skip the toast. */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

export const NETWORK_ERROR_KEY = 'common.errors.network';
export const SERVER_ERROR_KEY = 'common.errors.server';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

function isWrite(req: HttpRequest<unknown>): boolean {
  return !SAFE_METHODS.includes(req.method.toUpperCase());
}

/**
 * Turns failed same-origin /api/ calls into what the user sees, then rethrows the error:
 *
 * | Status       | Behaviour                                                                |
 * |--------------|--------------------------------------------------------------------------|
 * | 0 (network)  | Toast with the generic network message                                   |
 * | 400 + errors | Field errors go to FormErrorsService (forms show them), no toast         |
 * | 401          | Nothing shown: the login session handles it (renew / redirect)           |
 * | other 4xx    | Toast with the server's localized message (detail, else title)           |
 *              |   (no server text: generic message, as for 5xx)                            |
 * | 5xx          | Toast with the generic server message and the correlationId              |
 *
 * Only server texts or the generic messages are shown; nothing is logged or stored.
 */
export const problemDetailsInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isSameOriginApiUrl(req.url, inject(DOCUMENT))) {
    return next(req);
  }
  const toasts = inject(ToastService);
  const formErrors = inject(FormErrorsService);
  if (isWrite(req)) {
    formErrors.clear();
  }

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }
      const quiet = req.context.get(SKIP_ERROR_TOAST);
      const problem = problemDetailsOf(error);
      const status = error.status;

      if (status === 0) {
        if (!quiet) toasts.error({ messageKey: NETWORK_ERROR_KEY });
      } else if (status >= 500) {
        if (!quiet) {
          toasts.error({ messageKey: SERVER_ERROR_KEY, correlationId: problem.correlationId });
        }
      } else if (status === 401) {
        // Session expired or missing: the auth library renews or sends the user to login.
      } else if (status === 400 && problem.errors?.length) {
        formErrors.set(problem.errors);
      } else if (!quiet) {
        // No server text (e.g. a proxy error page): fall back to the generic message.
        const text = problemMessage(problem);
        toasts.error(
          text ? { text } : { messageKey: SERVER_ERROR_KEY, correlationId: problem.correlationId },
        );
      }
      return throwError(() => error);
    }),
  );
};
