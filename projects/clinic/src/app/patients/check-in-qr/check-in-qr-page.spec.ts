import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';
import { problemDetailsInterceptor } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { IntakeQr } from '../../admin/settings/patient-settings.models';
import { translocoTesting } from '../../testing';
import { CheckInQrPage } from './check-in-qr-page';

const URL = '/api/v1/patients/intake-qr';
const QRS: IntakeQr[] = [
  {
    centerId: 'c1',
    nameAr: 'المعادي',
    nameEn: 'Maadi',
    tokenVersion: 1,
    checkInUrl: 'https://checkin.example/c/token-1',
  },
  {
    centerId: 'c2',
    nameAr: 'الزمالك',
    nameEn: 'Zamalek',
    tokenVersion: 3,
    checkInUrl: 'https://checkin.example/c/token-2',
  },
];

async function setUp(list: IntakeQr[], lang: 'ar' | 'en' = 'ar') {
  TestBed.configureTestingModule({
    imports: [CheckInQrPage, translocoTesting()],
    providers: [
      provideZonelessChangeDetection(),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  TestBed.inject(LanguageService).use(lang, false);
  const backend = TestBed.inject(HttpTestingController);
  const transloco = TestBed.inject(TranslocoService);
  const fixture = TestBed.createComponent(CheckInQrPage);
  backend.expectOne(URL).flush(list);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return {
    el,
    backend,
    all: (id: string) => [...el.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)],
    t: (key: string, l?: string) => transloco.translate(key, {}, l),
  };
}

describe('CheckInQrPage', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('draws one A5 sheet per active center, QR made in the browser', async () => {
    const h = await setUp(QRS);
    const sheets = h.all('qr-sheet');
    expect(sheets.length).toBe(2);
    const images = h.all('qr-image') as HTMLImageElement[];
    expect(images.every((img) => img.src.startsWith('data:image/gif;base64,'))).toBeTrue();
    expect(images[0].src).not.toBe(images[1].src);
    expect(sheets[0].textContent).toContain('المعادي');
    expect(sheets[0].textContent).toContain('Maadi');
    const count = h.all('page-count')[0].textContent ?? '';
    expect(count).toContain('2');
    expect(count).not.toContain('patients.');
  });

  it('one center: no page count', async () => {
    const h = await setUp([QRS[0]]);
    expect(h.all('page-count').length).toBe(0);
    expect(h.all('preview-label').length).toBe(1);
  });

  it('prints Arabic (RTL) and English (LTR) instructions whatever the UI language', async () => {
    for (const lang of ['ar', 'en'] as const) {
      TestBed.resetTestingModule();
      const h = await setUp([QRS[0]], lang);
      const ar = h.all('steps-ar')[0];
      const en = h.all('steps-en')[0];
      // The sheet itself is RTL in both UI languages, so the printout never changes.
      expect(h.all('qr-sheet')[0].getAttribute('dir')).toBe('rtl');
      expect(ar.getAttribute('dir')).toBe('rtl');
      expect(en.getAttribute('dir')).toBe('ltr');
      expect(ar.querySelectorAll('li').length).toBe(3);
      expect(ar.textContent).toContain(h.t('patients.checkInQr.sheet.steps.1', 'ar'));
      expect(en.textContent).toContain(h.t('patients.checkInQr.sheet.steps.1', 'en'));
      expect(h.all('sheet-title-ar')[0].textContent?.trim()).toBe(
        h.t('patients.checkInQr.sheet.title', 'ar'),
      );
      expect(h.all('sheet-title-en')[0].textContent?.trim()).toBe(
        h.t('patients.checkInQr.sheet.title', 'en'),
      );
      h.backend.verify();
    }
  });

  it('page chrome follows the UI language', async () => {
    const h = await setUp(QRS, 'en');
    expect(h.el.textContent).toContain('Print');
    expect(h.all('print')[0].textContent?.trim()).toBe(h.t('patients.checkInQr.print', 'en'));
  });

  it('Print opens the browser print dialog', async () => {
    const h = await setUp(QRS);
    const print = spyOn(window, 'print');
    h.all('print')[0].click();
    expect(print).toHaveBeenCalled();
  });

  it('no active centers: empty state, nothing to print', async () => {
    const h = await setUp([]);
    expect(h.all('qr-sheet').length).toBe(0);
    expect((h.all('print')[0] as HTMLButtonElement).disabled).toBeTrue();
    expect(h.all('empty-state')[0].textContent).toContain(h.t('patients.checkInQr.emptyHint'));
    expect(h.all('preview-label').length).toBe(0);
  });
});
