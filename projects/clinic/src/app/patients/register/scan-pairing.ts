import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ClgAlert, ClgButton } from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import qrcode from 'qrcode-generator';
import { Subscription, exhaustMap, takeUntil, timer } from 'rxjs';

import { AdminErrors } from '../../admin/admin-errors';
import { IdCardFields, SCAN_POLLING, ScanApi, ScanSessionView } from '../../scan/scan-api';

type PairingState =
  | 'creating'
  | 'waiting'
  | 'processing'
  | 'expired'
  | 'failed'
  | 'cardNotFound'
  | 'unavailable'
  | 'error';

type FailedState = 'expired' | 'failed' | 'cardNotFound' | 'unavailable' | 'error';

/** The pairing URL as a QR image (data URL, so nothing is fetched or stored). */
export function qrDataUrl(text: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createDataURL(6, 4);
}

/** The desk's state for a FAILED session, by why it failed. */
function failedState(reason: ScanSessionView['failureReason']): FailedState {
  switch (reason) {
    case 'UNAVAILABLE':
      // The reader was down: a new QR code will not help, the details are typed instead.
      return 'unavailable';
    case 'CARD_NOT_FOUND':
      return 'cardNotFound';
    default:
      return 'failed';
  }
}

/**
 * Desk side of the ID scan (LLD-PAT-01 §4.3): opens a scan session, shows its pairing QR and
 * polls the session every 2 s for at most 5 min. The pairing URL holds the phone's secret, so it
 * is shown only as the QR. Emits the fields once the phone's upload has been read.
 */
@Component({
  selector: 'app-scan-pairing',
  imports: [TranslocoPipe, ClgAlert, ClgButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="flex flex-col items-center gap-3 rounded-lg border border-ink-200 bg-surface p-4 text-center shadow-sm md:p-6"
      data-testid="scan-pairing"
      [attr.aria-busy]="state() === 'creating'"
    >
      <h3 class="font-semibold text-forest-800">
        {{ 'patients.register.scan.title' | transloco }}
      </h3>
      @switch (state()) {
        @case ('creating') {
          <p class="flex items-center gap-2 text-sm text-ink-600">
            <span
              class="size-4 shrink-0 animate-spin rounded-full border-2 border-forest-200 border-t-forest-700 motion-reduce:animate-none"
              aria-hidden="true"
            ></span>
            {{ 'patients.register.scan.creating' | transloco }}
          </p>
        }
        @case ('waiting') {
          <img
            class="size-56 [image-rendering:pixelated]"
            data-testid="scan-qr"
            [src]="qr()"
            [alt]="'patients.register.scan.qrAlt' | transloco"
          />
          <p class="max-w-sm text-sm text-ink-600" role="status">
            {{ 'patients.register.scan.waiting' | transloco }}
          </p>
        }
        @case ('processing') {
          <p
            class="flex items-center gap-2 text-sm text-ink-600"
            role="status"
            data-testid="scan-processing"
          >
            <span
              class="size-4 shrink-0 animate-spin rounded-full border-2 border-forest-200 border-t-forest-700 motion-reduce:animate-none"
              aria-hidden="true"
            ></span>
            {{ 'patients.register.scan.processing' | transloco }}
          </p>
        }
        @default {
          <div class="w-full max-w-md text-start" role="alert">
            <clg-alert tone="warning" data-testid="scan-problem">{{ problem() }}</clg-alert>
          </div>
          @if (state() !== 'unavailable') {
            <button #retry clgButton type="button" data-testid="scan-retry" (click)="start()">
              {{ 'patients.register.scan.retry' | transloco }}
            </button>
          }
        }
      }
      <button clgButton variant="ghost" type="button" data-testid="scan-cancel" (click)="cancel()">
        {{ 'patients.register.scan.cancel' | transloco }}
      </button>
    </section>
  `,
})
export class ScanPairing implements OnInit {
  private readonly api = inject(ScanApi);
  private readonly polling = inject(SCAN_POLLING);
  private readonly errors = inject(AdminErrors);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly retry = viewChild<ElementRef<HTMLButtonElement>>('retry');

  readonly completed = output<IdCardFields>();
  readonly closed = output<void>();

  protected readonly state = signal<PairingState>('creating');
  protected readonly qr = signal('');
  protected readonly problem = signal('');
  private session?: Subscription;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  ngOnInit(): void {
    this.start();
  }

  start(): void {
    this.stop();
    this.state.set('creating');
    this.session = this.api.create().subscribe({
      next: (created) => {
        this.qr.set(qrDataUrl(created.pairingUrl));
        this.state.set('waiting');
        this.poll(created.id);
      },
      error: (error: unknown) => this.fail('error', error),
    });
  }

  protected cancel(): void {
    this.stop();
    this.closed.emit();
  }

  private poll(id: string): void {
    const { intervalMs, maxMs } = this.polling;
    let done = false;
    this.session = timer(intervalMs, intervalMs)
      .pipe(
        exhaustMap(() => this.api.get(id)),
        takeUntil(timer(maxMs)),
      )
      .subscribe({
        next: (view) => {
          done = this.onView(view);
          if (done) {
            this.stop();
          }
        },
        error: (error: unknown) => this.fail('error', error),
        complete: () => {
          if (!done) {
            this.fail('expired');
          }
        },
      });
  }

  /** True when the session reached its end. */
  private onView(view: ScanSessionView): boolean {
    switch (view.status) {
      case 'WAITING':
        return false;
      case 'PROCESSING':
        this.state.set('processing');
        return false;
      case 'COMPLETED':
        if (view.fields) {
          this.completed.emit(view.fields);
        } else {
          this.fail('expired');
        }
        return true;
      case 'FAILED':
        this.fail(failedState(view.failureReason));
        return true;
      default:
        this.fail('expired');
        return true;
    }
  }

  private fail(state: FailedState, error?: unknown): void {
    this.stop();
    this.qr.set('');
    const message = state === 'error' ? this.errors.handle(error, { inline: true }).message : null;
    this.problem.set(message ?? this.transloco.translate(`patients.register.scan.${state}`));
    this.state.set(state);
    if (state === 'cardNotFound') {
      // The next step is a new QR code: put the keyboard there.
      afterNextRender(() => this.retry()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  private stop(): void {
    this.session?.unsubscribe();
    this.session = undefined;
  }
}
