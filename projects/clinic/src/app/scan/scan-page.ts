import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgLogo, errorKey, problemDetailsOf } from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { ScanApi, sessionIdOf } from './scan-api';

type Side = 'front' | 'back';

interface Photo {
  blob: Blob;
  /** Object URL for the preview; revoked when replaced or when the page closes. */
  url: string;
}

/** The server takes at most 4 MB per side; phone photos are scaled down to this before upload. */
const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.85;

/**
 * Scales a photo down in memory (canvas, JPEG). Falls back to the original when the browser
 * cannot decode it. Nothing is written to browser storage.
 */
export async function shrink(file: Blob): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 2 * 1024 * 1024) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
    );
    return blob ?? file;
  } catch {
    return file;
  }
}

/**
 * Phone scan page (LLD-PAT-01 §4.3, §4.4): public, no login — the pairing token in the URL only
 * allows uploading the two photos to its desk session. The receptionist takes the front and the
 * back with the camera, checks the previews and sends them. The photos stay in memory and are
 * dropped after the upload; no patient data is ever shown here.
 */
@Component({
  selector: 'app-scan-page',
  imports: [TranslocoPipe, ClgButton, ClgLogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-h-screen flex-col bg-paper text-ink-900',
    '[attr.dir]': 'language.direction()',
    '[attr.lang]': 'language.language()',
  },
  template: `
    <header class="flex items-center justify-between border-b border-ink-200 bg-surface px-4 py-3">
      <span class="block h-9">
        <clg-logo class="h-full" variant="icon" [decorative]="true" />
      </span>
      <button
        clgButton
        variant="ghost"
        type="button"
        data-testid="language"
        (click)="language.toggle()"
      >
        {{ 'common.language.switch' | transloco }}
      </button>
    </header>

    <main class="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-6">
      <h1 class="font-display text-2xl text-forest-800">{{ 'scan.title' | transloco }}</h1>

      @if (!sessionId()) {
        <p
          class="rounded-md border-s-4 border-gold-500 bg-gold-50 px-3 py-2 text-ink-900"
          role="alert"
          data-testid="scan-invalid"
        >
          {{ 'scan.invalidLink' | transloco }}
        </p>
      } @else if (done()) {
        <div
          class="flex flex-col gap-2 rounded-md border-s-4 border-grove-600 bg-forest-50 px-4 py-4"
          role="status"
          data-testid="scan-done"
        >
          <p class="font-semibold">{{ 'scan.doneTitle' | transloco }}</p>
          <p class="text-sm text-ink-700">{{ 'scan.doneText' | transloco }}</p>
        </div>
      } @else {
        <p class="text-sm text-ink-600">{{ 'scan.intro' | transloco }}</p>

        @for (side of sides; track side) {
          <section
            class="flex flex-col gap-2 rounded-lg border border-ink-200 bg-surface p-3 shadow-sm"
            [attr.data-testid]="'side-' + side"
          >
            <h2 class="font-semibold">{{ 'scan.' + side | transloco }}</h2>
            @if (photos()[side]; as photo) {
              <img
                class="max-h-56 w-full rounded-md object-contain"
                [attr.data-testid]="'preview-' + side"
                [src]="photo.url"
                [alt]="'scan.previewAlt.' + side | transloco"
              />
            }
            <input
              #picker
              class="hidden"
              type="file"
              accept="image/jpeg,image/png"
              capture="environment"
              tabindex="-1"
              aria-hidden="true"
              [attr.data-testid]="'input-' + side"
              [attr.name]="side"
              (change)="onPicked(side, $event)"
            />
            <button
              clgButton
              type="button"
              [variant]="photos()[side] ? 'secondary' : 'primary'"
              [attr.data-testid]="'take-' + side"
              [disabled]="sending()"
              (click)="picker.click()"
            >
              {{ (photos()[side] ? 'scan.retake' : 'scan.take') | transloco }}
            </button>
          </section>
        }

        @if (problem()) {
          <p
            class="rounded-md border-s-4 border-gold-500 bg-gold-50 px-3 py-2 text-sm text-ink-900"
            role="alert"
            data-testid="scan-problem"
          >
            {{ problem() }}
          </p>
        }

        @if (!final()) {
          <button
            clgButton
            type="button"
            data-testid="scan-send"
            [disabled]="!ready() || sending()"
            variant="primary"
            [attr.aria-busy]="sending()"
            (click)="send()"
          >
            {{ (sending() ? 'scan.sending' : 'scan.send') | transloco }}
          </button>
        }
      }
    </main>
  `,
})
export class ScanPage {
  private readonly api = inject(ScanApi);
  private readonly transloco = inject(TranslocoService);
  protected readonly language = inject(LanguageService);

  /** Route param: the pairing token. */
  readonly token = input('');

  protected readonly sides: readonly Side[] = ['front', 'back'];
  protected readonly sessionId = computed(() => sessionIdOf(this.token()));
  protected readonly photos = signal<Partial<Record<Side, Photo>>>({});
  protected readonly ready = computed(() => !!this.photos().front && !!this.photos().back);
  protected readonly sending = signal(false);
  protected readonly done = signal(false);
  protected readonly problem = signal('');
  /** The pairing cannot be used again: the desk must show a new QR. */
  protected readonly final = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clear());
  }

  protected async onPicked(side: Side, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Let the same file be picked again; the File itself is kept only in memory.
    input.value = '';
    if (!file) {
      return;
    }
    this.problem.set('');
    const blob = await shrink(file);
    const previous = this.photos()[side];
    if (previous) {
      URL.revokeObjectURL(previous.url);
    }
    this.photos.update((photos) => ({
      ...photos,
      [side]: { blob, url: URL.createObjectURL(blob) },
    }));
  }

  protected send(): void {
    const { front, back } = this.photos();
    if (!front || !back || this.sending()) {
      return;
    }
    this.sending.set(true);
    this.problem.set('');
    this.api.upload(this.token(), front.blob, back.blob).subscribe({
      next: () => {
        this.sending.set(false);
        this.clear();
        this.done.set(true);
      },
      error: (error: unknown) => {
        this.sending.set(false);
        this.onError(error);
      },
    });
  }

  private onError(error: unknown): void {
    const response =
      error instanceof HttpErrorResponse ? error : new HttpErrorResponse({ status: 0 });
    const problem = problemDetailsOf(response);
    const code = problem.errors?.[0]?.code ?? problem.code;
    const key = code ? errorKey(code) : '';
    const text = key ? this.transloco.translate(key) : '';
    const known = text && text !== key;
    // 403 / 409 / 422: the pairing is spent or wrong; a bad photo (400) or the network can retry.
    // scan.ocr-unavailable (503): the reader is down, so retaking photos does not help.
    const final = [403, 409, 422].includes(response.status) || code === 'scan.ocr-unavailable';
    this.final.set(final);
    if (final) {
      this.clear();
    }
    this.problem.set(
      known
        ? text
        : this.transloco.translate(response.status === 0 ? 'scan.network' : 'scan.failed'),
    );
  }

  /** Drops the photos and their preview URLs. */
  private clear(): void {
    for (const photo of Object.values(this.photos())) {
      URL.revokeObjectURL(photo.url);
    }
    this.photos.set({});
  }
}
