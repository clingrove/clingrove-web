import { DOCUMENT } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { switchMap, take } from 'rxjs';

import { AuthService } from './auth.service';

/** True only for URLs on this app's own origin whose path starts with /api/. */
export function isSameOriginApiUrl(url: string, document: Document): boolean {
  const origin = document.defaultView?.location.origin;
  let parsed: URL;
  try {
    parsed = new URL(url, document.baseURI);
  } catch {
    return false;
  }
  return parsed.origin === origin && parsed.pathname.startsWith('/api/');
}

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
