import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { errorKey } from '../forms/control-error';
import { ToastService } from '../toast/toast.service';
import { FormErrorsService } from './form-errors.service';
import { ProblemDetails, problemDetailsOf, problemMessage } from './problem-details';
import { NETWORK_ERROR_KEY, SERVER_ERROR_KEY } from './problem-details.interceptor';

/** Text of a stale If-Match (412): someone else saved first. */
export const STALE_KEY = 'common.errors.stale';

export interface WriteError {
  status: number;
  problem: ProblemDetails;
  /** 412: the caller reloads the record. */
  stale: boolean;
  /** The error was shown next to a field (400 field errors or a code mapped to a field). */
  onField: boolean;
  /** The error text, translated from `errors.<code>` when the app has the key. */
  message: string | null;
}

/**
 * Shows a failed write whose request skipped the generic toast:
 * 412 → "changed by someone else"; 400 field errors stay on the fields (set by the
 * interceptor); a code listed in `codeFields` goes to that field; any other code is toasted
 * as `errors.<code>`, else the server's text, else the generic message.
 * Pass `inline: true` when the caller shows the message itself (e.g. R-5, R-6 on a row).
 */
@Injectable({ providedIn: 'root' })
export class WriteErrors {
  private readonly toasts = inject(ToastService);
  private readonly formErrors = inject(FormErrorsService);
  private readonly transloco = inject(TranslocoService);

  handle(
    error: unknown,
    options: { codeFields?: Readonly<Record<string, string>>; inline?: boolean } = {},
  ): WriteError {
    const response =
      error instanceof HttpErrorResponse ? error : new HttpErrorResponse({ status: 0 });
    const problem = problemDetailsOf(response);
    const status = response.status;
    const result: WriteError = {
      status,
      problem,
      stale: status === 412,
      onField: false,
      message: null,
    };
    if (status === 0) {
      this.toasts.error({ messageKey: NETWORK_ERROR_KEY });
    } else if (status >= 500) {
      this.toasts.error({ messageKey: SERVER_ERROR_KEY, correlationId: problem.correlationId });
    } else if (status === 401) {
      // The login session handles it.
    } else if (status === 412) {
      result.message = this.transloco.translate(STALE_KEY);
      this.toasts.error({ messageKey: STALE_KEY });
    } else if (status === 400 && problem.errors?.length) {
      result.onField = true;
    } else {
      result.message = this.message(problem);
      const field = problem.code ? options.codeFields?.[problem.code] : undefined;
      if (field) {
        this.formErrors.set([{ field, code: problem.code, message: result.message ?? undefined }]);
        result.onField = true;
      } else if (!options.inline) {
        this.toasts.error(
          result.message
            ? { text: result.message }
            : { messageKey: SERVER_ERROR_KEY, correlationId: problem.correlationId },
        );
      }
    }
    return result;
  }

  /** `errors.<code>` when the app has a text for it, else the server's localized text. */
  message(problem: ProblemDetails): string | null {
    if (problem.code) {
      const key = errorKey(problem.code);
      const text = this.transloco.translate(key);
      if (text && text !== key) {
        return text;
      }
    }
    return problemMessage(problem) ?? null;
  }
}
