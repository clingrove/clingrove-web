import { Injectable, signal } from '@angular/core';

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastInput {
  kind?: ToastKind;
  /** Translation key; used when `text` is not given. */
  messageKey?: string;
  /** Ready text, e.g. the server's localized Problem Details message. Shown as is. */
  text?: string;
  /** Shown under the message so support can find the request in the logs. */
  correlationId?: string;
  /** Auto-close after this many ms; 0 keeps it until closed. Default: 5 s, errors stay. */
  durationMs?: number;
}

export interface Toast extends ToastInput {
  id: number;
  kind: ToastKind;
}

/** In-memory toasts shown by the shell. Never stored or logged. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly state = signal<readonly Toast[]>([]);
  readonly toasts = this.state.asReadonly();

  show(input: ToastInput): number {
    const toast: Toast = { ...input, kind: input.kind ?? 'info', id: this.nextId++ };
    this.state.update((list) => [...list, toast]);
    const duration = input.durationMs ?? (toast.kind === 'error' ? 0 : 5000);
    if (duration > 0) {
      setTimeout(() => this.dismiss(toast.id), duration);
    }
    return toast.id;
  }

  success(messageKey: string): number {
    return this.show({ kind: 'success', messageKey });
  }

  error(input: Omit<ToastInput, 'kind'>): number {
    return this.show({ ...input, kind: 'error' });
  }

  dismiss(id: number): void {
    this.state.update((list) => list.filter((toast) => toast.id !== id));
  }

  clear(): void {
    this.state.set([]);
  }
}
