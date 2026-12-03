import { HttpErrorResponse } from '@angular/common/http';

/** One invalid field of a 400 validation error (LLD-PLT-03 §5). */
export interface ProblemFieldError {
  field: string;
  code?: string;
  message?: string;
}

/** RFC 9457 Problem Details as sent by Clingrove services (LLD-PLT-02, LLD-PLT-03 §5). */
export interface ProblemDetails {
  type?: string;
  status?: number;
  code?: string;
  title?: string;
  detail?: string;
  instance?: string;
  correlationId?: string;
  errors?: ProblemFieldError[];
}

export const CORRELATION_ID_HEADER = 'X-Correlation-Id';

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

function fieldErrors(value: unknown): ProblemFieldError[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item): ProblemFieldError[] => {
    const record = (item ?? {}) as Record<string, unknown>;
    const field = text(record['field']);
    return field ? [{ field, code: text(record['code']), message: text(record['message']) }] : [];
  });
}

/** Reads the Problem Details body of an HTTP error; missing or malformed parts are left out. */
export function problemDetailsOf(error: HttpErrorResponse): ProblemDetails {
  let body: unknown = error.error;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  const record = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  return {
    type: text(record['type']),
    status: typeof record['status'] === 'number' ? record['status'] : error.status,
    code: text(record['code']),
    title: text(record['title']),
    detail: text(record['detail']),
    instance: text(record['instance']),
    correlationId: text(record['correlationId']) ?? text(error.headers?.get(CORRELATION_ID_HEADER)),
    errors: fieldErrors(record['errors']),
  };
}

/** The server's localized message: "detail" when present, else "title". */
export function problemMessage(problem: ProblemDetails): string | undefined {
  return problem.detail ?? problem.title;
}
