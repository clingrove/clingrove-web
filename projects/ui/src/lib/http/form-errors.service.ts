import { Injectable, Signal, computed, signal } from '@angular/core';

import { ProblemFieldError } from './problem-details';

/**
 * Field errors of the last failed /api/ request (400 with "errors"), keyed by field name.
 * Forms bind to errorFor('field'); the messages are the server's localized texts.
 */
@Injectable({ providedIn: 'root' })
export class FormErrorsService {
  private readonly state = signal<Readonly<Record<string, string>>>({});

  /** All current field errors. */
  readonly errors = this.state.asReadonly();
  readonly hasErrors = computed(() => Object.keys(this.state()).length > 0);

  errorFor(field: string): Signal<string | null> {
    return computed(() => this.state()[field] ?? null);
  }

  set(errors: readonly ProblemFieldError[]): void {
    const next: Record<string, string> = {};
    for (const error of errors) {
      // First message per field wins; fall back to the stable code if the server sent no text.
      next[error.field] ??= error.message ?? error.code ?? '';
    }
    this.state.set(next);
  }

  clear(field?: string): void {
    if (field === undefined) {
      this.state.set({});
      return;
    }
    if (field in this.state()) {
      const rest = { ...this.state() };
      delete rest[field];
      this.state.set(rest);
    }
  }
}
