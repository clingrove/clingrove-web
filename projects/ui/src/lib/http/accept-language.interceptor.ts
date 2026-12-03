import { DOCUMENT } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { isSameOriginApiUrl } from './api-url';

/** Sends the active UI language as Accept-Language on every same-origin /api/ call. */
export const acceptLanguageInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isSameOriginApiUrl(req.url, inject(DOCUMENT))) {
    return next(req);
  }
  const lang = inject(TranslocoService).getActiveLang();
  return next(lang ? req.clone({ setHeaders: { 'Accept-Language': lang } }) : req);
};
