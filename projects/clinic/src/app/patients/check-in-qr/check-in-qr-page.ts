import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgEmptyState, ClgPageHeader, ClgProgressBar } from '@clingrove/ui';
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
  imports: [TranslocoPipe, ClgButton, ClgEmptyState, ClgPageHeader, ClgProgressBar],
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
    <section class="mx-auto flex max-w-3xl flex-col gap-6 print:max-w-none print:gap-0">
      <div class="print:hidden">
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
            {{ 'patients.checkInQr.print' | transloco }}
          </button>
        </clg-page-header>
        <p class="mt-2 text-sm text-ink-600">{{ 'patients.checkInQr.hint' | transloco }}</p>
      </div>
      @if (loading()) {
        <clg-progress-bar />
      }
      @if (!loading() && sheets().length === 0) {
        <clg-empty-state titleKey="patients.checkInQr.empty" />
      }
      @for (s of sheets(); track s.qr.centerId) {
        <article
          class="sheet mx-auto flex w-full max-w-[148mm] flex-col items-center gap-4 rounded-lg border border-ink-200 bg-white p-6 text-center text-ink-900 shadow-sm"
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
            <div class="grid w-full grid-cols-2 gap-4 text-start text-sm">
              <div lang="ar" dir="rtl" data-testid="steps-ar">
                <p class="mb-1 font-semibold">{{ t.ar.scan }}</p>
                <ol class="list-decimal space-y-1 ps-5">
                  @for (step of t.ar.steps; track $index) {
                    <li>{{ step }}</li>
                  }
                </ol>
              </div>
              <div lang="en" dir="ltr" data-testid="steps-en">
                <p class="mb-1 font-semibold">{{ t.en.scan }}</p>
                <ol class="list-decimal space-y-1 ps-5">
                  @for (step of t.en.steps; track $index) {
                    <li>{{ step }}</li>
                  }
                </ol>
              </div>
            </div>
            <footer class="mt-auto flex w-full justify-between gap-4 text-xs text-ink-600">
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
