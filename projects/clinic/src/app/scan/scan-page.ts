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

import { PhotoWarning, photoQuality } from './photo-quality';
import { ScanApi, sessionIdOf } from './scan-api';

type Side = 'front' | 'back';

interface Photo {
  blob: Blob;
  /** Object URL for the preview; revoked when replaced or when the page closes. */
  url: string;
  /** Size, sharpness and exposure hints for the preview; they never block sending. */
  warnings: readonly PhotoWarning[];
  /** The receptionist chose "Use this photo". */
  accepted: boolean;
  /** The reader found no card in it: only Retake is offered. */
  noCard?: boolean;
}

/** clingrove-ocr found no card in a photo (422): retake it, the pairing can still be used. */
const CARD_NOT_FOUND = 'ocr.card-not-found';

/** ID-1 card (85.6 × 53.98 mm) width / height, for the framing outline. */
export const CARD_ASPECT = 1.585;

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

/** Quality warnings for the original photo; none when the browser cannot decode it. */
async function checkPhoto(file: Blob): Promise<PhotoWarning[]> {
  try {
    const bitmap = await createImageBitmap(file);
    try {
      return photoQuality(bitmap);
    } finally {
      bitmap.close();
    }
  } catch {
    return [];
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
            @if (photos()[side]; as photo) {
              <img
                class="max-h-56 w-full rounded-md object-contain"
                [attr.data-testid]="'preview-' + side"
                [src]="photo.url"
                [alt]="'scan.previewAlt.' + side | transloco"
              />
              @if (photo.warnings.length) {
                <ul
                  class="flex flex-col gap-1 rounded-md border-s-4 border-gold-500 bg-gold-50 px-3 py-2 text-sm text-ink-900"
                  aria-live="polite"
                  [attr.data-testid]="'warnings-' + side"
                >
                  @for (warning of photo.warnings; track warning) {
                    <li [attr.data-testid]="'warning-' + side + '-' + warning">
                      {{ 'scan.quality.' + warning | transloco }}
                    </li>
                  }
                </ul>
              }
              <div class="flex gap-2" [attr.data-testid]="'actions-' + side">
                <button
                  clgButton
                  class="flex-1"
                  type="button"
                  variant="secondary"
                  [attr.data-testid]="'retake-' + side"
                  [disabled]="sending()"
                  (click)="retake(side, picker)"
                >
                  {{ 'scan.retake' | transloco }}
                </button>
                @if (!photo.accepted && !photo.noCard) {
                  <button
                    clgButton
                    class="flex-1"
                    type="button"
                    variant="primary"
                    [attr.data-testid]="'use-' + side"
                    (click)="use(side)"
                  >
                    {{ 'scan.use' | transloco }}
                  </button>
                }
              </div>
            } @else {
              <div
                class="flex w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-forest-600 bg-ink-900 px-4 py-3 text-center text-sm text-paper"
                role="img"
                [style.aspect-ratio]="cardAspect"
                [attr.aria-label]="'scan.frameLabel' | transloco"
                [attr.data-testid]="'frame-' + side"
              ></div>
              <ul
                class="flex flex-col gap-1 ps-5 text-sm text-ink-700 list-disc"
                [attr.data-testid]="'hints-' + side"
              >
                @for (hint of hints; track hint) {
                  <li>{{ 'scan.hints.' + hint | transloco }}</li>
                }
              </ul>
              <button
                clgButton
                type="button"
                variant="primary"
                [attr.data-testid]="'take-' + side"
                [disabled]="sending()"
                (click)="picker.click()"
              >
                {{ 'scan.take' | transloco }}
              </button>
            }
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
  protected readonly hints = ['flat', 'fill', 'glare'] as const;
  protected readonly cardAspect = CARD_ASPECT;
  protected readonly sessionId = computed(() => sessionIdOf(this.token()));
  protected readonly photos = signal<Partial<Record<Side, Photo>>>({});
  protected readonly ready = computed(
    () => !!this.photos().front?.accepted && !!this.photos().back?.accepted,
  );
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
    const warnings = await checkPhoto(file);
    const blob = await shrink(file);
    this.drop(side);
    this.photos.update((photos) => ({
      ...photos,
      [side]: { blob, url: URL.createObjectURL(blob), warnings, accepted: false },
    }));
  }

  /** Drops the photo, shows the card outline again and opens the camera. */
  protected retake(side: Side, picker: HTMLInputElement): void {
    this.drop(side);
    picker.click();
  }

  protected use(side: Side): void {
    this.photos.update((photos) => {
      const photo = photos[side];
      return photo ? { ...photos, [side]: { ...photo, accepted: true } } : photos;
    });
  }

  private drop(side: Side): void {
    const photo = this.photos()[side];
    if (!photo) {
      return;
    }
    URL.revokeObjectURL(photo.url);
    this.photos.update((photos) => {
      const rest = { ...photos };
      delete rest[side];
      return rest;
    });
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
    if (code === CARD_NOT_FOUND) {
      this.final.set(false);
      this.markNoCard(problem.errors?.map((e) => e.field) ?? []);
      this.problem.set(text);
      return;
    }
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

  /** The sides the problem names, or both: kept, but they must be retaken before sending. */
  private markNoCard(fields: readonly string[]): void {
    const named = this.sides.filter((side) => fields.includes(side));
    const failed = named.length ? named : this.sides;
    this.photos.update((photos) => {
      const next = { ...photos };
      for (const side of failed) {
        const photo = next[side];
        if (photo) {
          next[side] = { ...photo, accepted: false, noCard: true };
        }
      }
      return next;
    });
  }

  /** Drops the photos and their preview URLs. */
  private clear(): void {
    for (const photo of Object.values(this.photos())) {
      URL.revokeObjectURL(photo.url);
    }
    this.photos.set({});
  }
}
