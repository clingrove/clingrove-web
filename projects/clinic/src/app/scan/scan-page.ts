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
import { ClgAlert, ClgBadge, ClgButton, ClgLogo, errorKey, problemDetailsOf } from '@clingrove/ui';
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
  imports: [TranslocoPipe, ClgAlert, ClgBadge, ClgButton, ClgLogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-h-screen flex-col bg-paper text-ink-900',
    '[attr.dir]': 'language.direction()',
    '[attr.lang]': 'language.language()',
  },
  template: `
    <header class="flex items-center justify-between border-b border-ink-200 bg-surface px-4 py-2">
      <span class="block h-9">
        <clg-logo class="h-full" variant="icon" [decorative]="true" />
      </span>
      <button
        clgButton
        class="min-h-11"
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
        <div
          class="flex flex-col items-center gap-3 rounded-lg border border-gold-300 bg-surface px-6 py-8 text-center"
          role="alert"
        >
          <span
            class="flex size-14 items-center justify-center rounded-full bg-gold-50 text-gold-700"
            aria-hidden="true"
          >
            <svg class="size-7" viewBox="0 0 20 20" fill="currentColor">
              <path
                fill-rule="evenodd"
                d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                clip-rule="evenodd"
              />
            </svg>
          </span>
          <p class="text-ink-900" data-testid="scan-invalid">
            {{ 'scan.invalidLink' | transloco }}
          </p>
        </div>
      } @else if (done()) {
        <div
          class="flex flex-col items-center gap-3 rounded-lg border border-forest-200 bg-surface px-6 py-8 text-center"
          role="status"
          data-testid="scan-done"
        >
          <span
            class="flex size-14 items-center justify-center rounded-full bg-forest-50 text-forest-700"
            aria-hidden="true"
          >
            <svg class="size-8" viewBox="0 0 20 20" fill="currentColor">
              <path
                fill-rule="evenodd"
                d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
                clip-rule="evenodd"
              />
            </svg>
          </span>
          <p class="text-lg font-semibold text-forest-800">{{ 'scan.doneTitle' | transloco }}</p>
          <p class="text-sm text-ink-700">{{ 'scan.doneText' | transloco }}</p>
        </div>
      } @else {
        <p class="text-sm text-ink-600">{{ 'scan.intro' | transloco }}</p>

        @for (side of sides; track side) {
          <section
            class="flex flex-col gap-3 rounded-lg border bg-surface p-3 shadow-sm transition-colors"
            [class.border-ink-200]="!photos()[side]?.accepted"
            [class.border-grove-500]="photos()[side]?.accepted"
            [attr.data-testid]="'side-' + side"
          >
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-semibold">{{ 'scan.' + side | transloco }}</h2>
              @if (photos()[side]?.accepted) {
                <clg-badge tone="success" [attr.data-testid]="'ready-' + side">
                  {{ 'scan.ready' | transloco }}
                </clg-badge>
              }
            </div>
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
                <div
                  class="flex items-start gap-2 rounded-md border border-gold-300 bg-gold-50 px-3 py-2 text-sm text-gold-800"
                  aria-live="polite"
                >
                  <svg
                    class="mt-0.5 size-4 shrink-0"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fill-rule="evenodd"
                      d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                      clip-rule="evenodd"
                    />
                  </svg>
                  <ul class="flex flex-col gap-1" [attr.data-testid]="'warnings-' + side">
                    @for (warning of photo.warnings; track warning) {
                      <li [attr.data-testid]="'warning-' + side + '-' + warning">
                        {{ 'scan.quality.' + warning | transloco }}
                      </li>
                    }
                  </ul>
                </div>
              }
              <div class="flex gap-2" [attr.data-testid]="'actions-' + side">
                <button
                  clgButton
                  class="min-h-11 flex-1"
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
                    class="min-h-11 flex-1"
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
              <!-- ID-1 card shape: aspect-[1.585] matches CARD_ASPECT. -->
              <div
                class="flex aspect-[1.585] w-full items-center justify-center rounded-xl border-2 border-dashed border-forest-600 bg-ink-900 p-6"
                role="img"
                [attr.aria-label]="'scan.frameLabel' | transloco"
                [attr.data-testid]="'frame-' + side"
              >
                <svg
                  class="h-full max-h-28 text-paper/30"
                  viewBox="0 0 86 54"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <rect x="1" y="1" width="84" height="52" rx="5" />
                  @if (side === 'front') {
                    <rect x="8" y="10" width="20" height="26" rx="2" />
                    <path d="M36 14h40M36 22h32M36 30h36M8 44h68" />
                  } @else {
                    <path d="M8 12h70M8 20h56M8 28h64M8 42h70M8 47h70" />
                  }
                </svg>
              </div>
              <ul
                class="grid grid-cols-3 gap-2 text-center text-xs text-ink-700"
                [attr.data-testid]="'hints-' + side"
              >
                @for (hint of hints; track hint) {
                  <li class="flex flex-col items-center gap-1">
                    <svg
                      class="size-5 text-forest-700"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      @switch (hint) {
                        @case ('flat') {
                          <path d="M2.5 13.5 6 7h11.5L14 13.5H2.5Z" />
                        }
                        @case ('fill') {
                          <path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4M7 8h6v4H7z" />
                        }
                        @default {
                          <path
                            d="M10 3v1.5M10 15.5V17M3 10h1.5M15.5 10H17M5 5l1 1M14 14l1 1M15 5l-1 1M3 17 17 3M12.5 8.5a3 3 0 0 0-4 4"
                          />
                        }
                      }
                    </svg>
                    <span>{{ 'scan.hints.' + hint | transloco }}</span>
                  </li>
                }
              </ul>
              <button
                clgButton
                class="min-h-11"
                type="button"
                variant="primary"
                [attr.data-testid]="'take-' + side"
                [disabled]="sending()"
                (click)="picker.click()"
              >
                <svg
                  class="size-5"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path
                    d="M2.75 6.75a1 1 0 0 1 1-1h2.5l1.5-2h4.5l1.5 2h2.5a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1H3.75a1 1 0 0 1-1-1v-8.5Z"
                  />
                  <circle cx="10" cy="10.75" r="3" />
                </svg>
                {{ 'scan.take' | transloco }}
              </button>
            }
          </section>
        }

        @if (problem()) {
          <div role="alert">
            <clg-alert tone="warning" data-testid="scan-problem">{{ problem() }}</clg-alert>
          </div>
        }

        @if (!final()) {
          <!-- Kept in reach on a phone: the status and Send stay at the bottom of the screen. -->
          <div
            class="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t border-ink-200 bg-paper px-4 py-3"
          >
            <p class="text-center text-sm text-ink-700" aria-live="polite" data-testid="progress">
              {{
                'scan.progress'
                  | transloco
                    : { n: (photos().front?.accepted ? 1 : 0) + (photos().back?.accepted ? 1 : 0) }
              }}
            </p>
            <button
              clgButton
              class="min-h-11"
              type="button"
              data-testid="scan-send"
              [disabled]="!ready() || sending()"
              variant="primary"
              [attr.aria-busy]="sending()"
              (click)="send()"
            >
              {{ (sending() ? 'scan.sending' : 'scan.send') | transloco }}
            </button>
          </div>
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
