import { DOCUMENT } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { isSameOriginApiUrl } from '@clingrove/ui';
import { switchMap, take } from 'rxjs';

import { AuthService } from './auth.service';

/** Adds "Authorization: Bearer <access token>" to same-origin /api/ calls, never elsewhere. */
export const apiTokenInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isSameOriginApiUrl(req.url, inject(DOCUMENT))) {
    return next(req);
  }
  return inject(AuthService)
    .accessToken()
    .pipe(
      take(1),
      switchMap((token) =>
        next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req),
      ),
    );
};
