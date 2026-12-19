import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * For a `<list>/:id` route: matches only when the last segment is a UUID, else redirects to
 * `redirectTo` before the edit component loads or reads anything (e.g. a removed "new" route).
 */
export function uuidIdGuard(redirectTo: string): CanMatchFn {
  return (_route, segments) => {
    const id = segments.at(-1)?.path ?? '';
    return UUID.test(id) || inject(Router).parseUrl(redirectTo);
  };
}
