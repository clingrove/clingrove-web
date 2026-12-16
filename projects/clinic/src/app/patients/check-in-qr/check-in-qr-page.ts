import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgEmptyState, ClgPageHeader } from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { combineLatest, map } from 'rxjs';

import { IntakeQr } from '../../admin/settings/patient-settings.models';
import { PatientsApi } from '../patients-api';
import { qrDataUrl } from '../register/scan-pairing';

/** Texts of the printed sheet, in both languages whatever the UI language. */
interface SheetTexts {
  title: string;
  scan: string;
  steps: string[];
  help: string;
}

interface Sheet {
  qr: IntakeQr;
  image: string;
}

/**
 * Receptionist: printable check-in QR of each of their active centers (LLD-PAT-03 §6, §7;
 * LLD-PAT-02 §4.1). One A5 sheet per center with Arabic and English instructions. The QR is
 * drawn in the browser; nothing is fetched from a third party.
 */
@Component({
  selector: 'app-check-in-qr-page',
  imports: [TranslocoPipe, ClgButton, ClgEmptyState, ClgPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    @page {
      size: A5 portrait;
      margin: 10mm;
    }
    @media print {
      .sheet {
        break-after: page;
        break-inside: avoid;
        box-shadow: none;
        border: none;
        min-height: 188mm;
        margin: 0;
      }
      .sheet:last-child {
        break-after: auto;
      }
    }
  `,
  template: `
    <section
      class="mx-auto flex max-w-screen-2xl flex-col gap-6 print:max-w-none print:gap-0"
      [attr.aria-busy]="loading()"
    >
      <div class="flex flex-col gap-4 print:hidden">
        <clg-page-header eyebrowKey="patients.eyebrow" titleKey="patients.checkInQr.title">
          <button
            clgButton
            clgPageHeaderActions
            variant="primary"
            type="button"
            data-testid="print"
            [disabled]="sheets().length === 0"
            (click)="print()"
          >
            <svg
              class="size-4"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path
                d="M5.5 7V2.75h9V7M5.5 14.5H3.75a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h12.5a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1H14.5M5.5 11.5h9v5.75h-9z"
              />
            </svg>
            {{ 'patients.checkInQr.print' | transloco }}
          </button>
        </clg-page-header>
        <p
          class="flex items-start gap-2 rounded-md border border-ink-200 bg-ink-50 px-3 py-2 text-sm text-ink-700"
          role="note"
          data-testid="hint"
        >
          <svg
            class="mt-0.5 size-4 shrink-0 text-ink-500"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z"
              clip-rule="evenodd"
            />
          </svg>
          <span>
            {{ 'patients.checkInQr.hint' | transloco }}
            @if (sheets().length > 1) {
              <span class="font-semibold text-ink-900" data-testid="page-count">
                {{ 'patients.checkInQr.pages' | transloco: { n: sheets().length } }}
              </span>
            }
          </span>
        </p>
      </div>
      @if (loading()) {
        <!-- Sheet-shaped placeholder while the centers load. -->
        <div
          class="mx-auto flex w-full max-w-[148mm] animate-pulse flex-col items-center gap-4 rounded-lg border border-ink-200 bg-surface p-6 motion-reduce:animate-none print:hidden"
          aria-hidden="true"
          data-testid="loading"
        >
          <div class="h-7 w-48 rounded bg-ink-100"></div>
          <div class="h-5 w-32 rounded bg-ink-100"></div>
          <div class="size-64 rounded bg-ink-100"></div>
          <div class="grid w-full grid-cols-2 gap-4">
            <div class="h-20 rounded bg-ink-100"></div>
            <div class="h-20 rounded bg-ink-100"></div>
          </div>
        </div>
      }
      @if (!loading() && sheets().length === 0) {
        <clg-empty-state
          titleKey="patients.checkInQr.empty"
          messageKey="patients.checkInQr.emptyHint"
        >
          <svg
            clgEmptyStateIcon
            class="mb-1 size-10 text-ink-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18v2M18 18h2v2h-2"
            />
          </svg>
        </clg-empty-state>
      }
      @if (sheets().length > 0) {
        <p
          class="text-center text-xs font-semibold tracking-wider text-ink-500 uppercase print:hidden"
          data-testid="preview-label"
        >
          {{ 'patients.checkInQr.preview' | transloco }}
        </p>
      }
      @for (s of sheets(); track s.qr.centerId) {
        <!-- Fixed RTL so the printout is the same whatever the UI language: Arabic on the right. -->
        <article
          class="sheet mx-auto flex w-full max-w-[148mm] flex-col items-center gap-4 rounded-lg border border-ink-200 bg-white p-6 text-center text-ink-900 shadow-sm print:p-0"
          dir="rtl"
          data-testid="qr-sheet"
        >
          @if (texts(); as t) {
            <header class="flex w-full flex-col gap-1">
              <h2
                class="text-2xl font-bold text-forest-800"
                lang="ar"
                dir="rtl"
                data-testid="sheet-title-ar"
              >
                {{ t.ar.title }}
              </h2>
              <p
                class="text-lg font-semibold text-forest-800"
                lang="en"
                dir="ltr"
                data-testid="sheet-title-en"
              >
                {{ t.en.title }}
              </p>
            </header>
            <div class="flex flex-col gap-0.5" data-testid="sheet-center">
              <span class="text-lg font-semibold" lang="ar" dir="rtl">{{ s.qr.nameAr }}</span>
              <span class="text-sm text-ink-700" lang="en" dir="ltr">{{ s.qr.nameEn }}</span>
            </div>
            <img
              class="size-64 [image-rendering:pixelated]"
              data-testid="qr-image"
              [src]="s.image"
              [alt]="'patients.checkInQr.qrAlt' | transloco: { center: centerName(s.qr) }"
            />
            <div class="grid w-full grid-cols-2 text-start">
              <div class="border-e border-ink-200 pe-4" lang="ar" dir="rtl" data-testid="steps-ar">
                <h3 class="mb-2 text-base font-semibold text-forest-800">{{ t.ar.scan }}</h3>
                <ol class="flex flex-col gap-2">
                  @for (step of t.ar.steps; track $index) {
                    <li class="flex items-start gap-2 text-base leading-snug">
                      <span
                        class="inline-flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-forest-700 text-xs font-bold text-forest-800 tabular-nums"
                        aria-hidden="true"
                        >{{ $index + 1 }}</span
                      >
                      <span>{{ step }}</span>
                    </li>
                  }
                </ol>
              </div>
              <div class="ps-4" lang="en" dir="ltr" data-testid="steps-en">
                <h3 class="mb-2 font-sans text-base font-semibold text-forest-800">
                  {{ t.en.scan }}
                </h3>
                <ol class="flex flex-col gap-2">
                  @for (step of t.en.steps; track $index) {
                    <li class="flex items-start gap-2 text-base leading-snug">
                      <span
                        class="inline-flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-forest-700 text-xs font-bold text-forest-800 tabular-nums"
                        aria-hidden="true"
                        >{{ $index + 1 }}</span
                      >
                      <span>{{ step }}</span>
                    </li>
                  }
                </ol>
              </div>
            </div>
            <footer
              class="mt-auto flex w-full justify-between gap-4 border-t border-ink-200 pt-3 text-sm text-ink-700"
            >
              <span lang="ar" dir="rtl">{{ t.ar.help }}</span>
              <span lang="en" dir="ltr">{{ t.en.help }}</span>
            </footer>
          }
        </article>
      }
    </section>
  `,
})
export class CheckInQrPage {
  private readonly api = inject(PatientsApi);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(true);
  protected readonly sheets = signal<Sheet[]>([]);

  /** Both languages' sheet texts (loads the other language if needed). */
  protected readonly texts = toSignal(
    combineLatest([this.sheetTexts('ar'), this.sheetTexts('en')]).pipe(
      map(([ar, en]) => ({ ar, en })),
    ),
  );

  private readonly lang = computed(() => this.language.language());

  constructor() {
    this.api.intakeQr().subscribe({
      next: (list) => {
        this.sheets.set(list.map((qr) => ({ qr, image: qrDataUrl(qr.checkInUrl) })));
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected centerName(qr: IntakeQr): string {
    return this.lang() === 'ar' ? qr.nameAr : qr.nameEn;
  }

  protected print(): void {
    window.print();
  }

  private sheetTexts(lang: 'ar' | 'en') {
    return this.transloco
      .selectTranslateObject<SheetTexts>('patients.checkInQr.sheet', {}, lang)
      .pipe(map((t) => ({ ...t, steps: Object.values(t.steps ?? {}) as string[] })));
  }
}
