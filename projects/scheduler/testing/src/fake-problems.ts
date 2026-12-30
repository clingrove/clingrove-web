import { HttpErrorResponse } from '@angular/common/http';

/** Problem Details as the services send them, for both fakes. */
export function problem(status: number, code: string, extra: object = {}): HttpErrorResponse {
  return new HttpErrorResponse({
    status,
    error: { status, code, title: `Fake scheduler error: ${code}`, ...extra },
  });
}

export function notFound(): HttpErrorResponse {
  return problem(404, 'common.not-found');
}

export function forbidden(): HttpErrorResponse {
  return problem(403, 'common.forbidden');
}

export function invalid(field: string, code = 'common.validation'): HttpErrorResponse {
  return problem(400, code, { errors: [{ field, code: 'invalid' }] });
}
