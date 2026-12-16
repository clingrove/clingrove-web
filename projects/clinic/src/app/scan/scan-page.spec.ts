import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';
import { problemDetailsInterceptor } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { translocoTesting } from '../testing';
import { PAIRING_TOKEN_HEADER, SCAN_SESSIONS_API, sessionIdOf } from './scan-api';
import { CARD_ASPECT, ScanPage } from './scan-page';
import { PAIRING_TOKEN, SESSION_ID, pngFile, waitFor } from './scan-testing';

const UPLOAD = `${SCAN_SESSIONS_API}/${SESSION_ID}/upload`;

async function setUp(token = PAIRING_TOKEN) {
  TestBed.configureTestingModule({
    imports: [ScanPage, translocoTesting()],
    providers: [
      provideZonelessChangeDetection(),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  TestBed.inject(LanguageService).use('ar', false);
  const transloco = TestBed.inject(TranslocoService);
  const fixture = TestBed.createComponent(ScanPage);
  fixture.componentRef.setInput('token', token);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const byId = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  return {
    fixture,
    el,
    byId,
    backend: TestBed.inject(HttpTestingController),
    t: (key: string) => transloco.translate(key),
    /** Takes a photo and keeps it ("Use this photo"). */
    async pick(side: 'front' | 'back') {
      await this.snap(side);
      byId(`use-${side}`)!.click();
      await fixture.whenStable();
    },
    /** Takes a photo; the preview waits for "Use this photo" or "Retake". */
    async snap(side: 'front' | 'back') {
      const input = byId(`input-${side}`) as HTMLInputElement;
      const files = new DataTransfer();
      files.items.add(pngFile(`${side}.png`));
      input.files = files.files;
      input.dispatchEvent(new Event('change'));
      await waitFor(() => {
        fixture.detectChanges();
        return byId(`preview-${side}`) !== null;
      });
    },
  };
}

describe('ScanPage', () => {
  it('reads the session from the pairing token', () => {
    expect(sessionIdOf(PAIRING_TOKEN)).toBe(SESSION_ID);
    expect(sessionIdOf('nope')).toBeNull();
    expect(sessionIdOf(`${SESSION_ID}.x.short`)).toBeNull();
  });

  it('a malformed link asks to scan the QR again', async () => {
    const h = await setUp('not-a-token');
    expect(h.byId('scan-invalid')?.textContent?.trim()).toBe(h.t('scan.invalidLink'));
    expect(h.byId('input-front')).toBeNull();
  });

  it('takes the front and back with the camera and previews them', async () => {
    const h = await setUp();
    const front = h.byId('input-front') as HTMLInputElement;
    expect(front.getAttribute('capture')).toBe('environment');
    expect(front.accept).toBe('image/jpeg,image/png');
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeTrue();

    await h.pick('front');
    expect((h.byId('preview-front') as HTMLImageElement).src).toMatch(/^blob:/);
    expect(h.byId('retake-front')?.textContent?.trim()).toBe(h.t('scan.retake'));
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeTrue();
    await h.pick('back');
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeFalse();
  });

  it('marks each used side Ready and counts them above Send', async () => {
    const h = await setUp();
    const progress = () => h.byId('progress')?.textContent?.trim() ?? '';
    expect(progress()).toContain('0');
    expect(progress()).not.toContain('scan.');
    expect(h.byId('ready-front')).toBeNull();
    await h.pick('front');
    expect(h.byId('ready-front')?.textContent?.trim()).toBe(h.t('scan.ready'));
    expect(progress()).toContain('1');
    await h.pick('back');
    expect(h.byId('ready-back')).not.toBeNull();
    expect(progress()).toContain('2');
  });

  it('shows a card-shaped outline with the framing hints before each photo', async () => {
    const h = await setUp();
    for (const side of ['front', 'back']) {
      const frame = h.byId(`frame-${side}`)!;
      const box = frame.getBoundingClientRect();
      expect(box.width / box.height).toBeCloseTo(CARD_ASPECT, 1);
      expect(frame.getAttribute('aria-label')).toBe(h.t('scan.frameLabel'));
      const hints = Array.from(h.byId(`hints-${side}`)!.querySelectorAll('li'), (li) =>
        li.textContent?.trim(),
      );
      expect(hints).toEqual([
        h.t('scan.hints.flat'),
        h.t('scan.hints.fill'),
        h.t('scan.hints.glare'),
      ]);
    }
  });

  it('after a photo shows the preview, its warnings, Retake and Use this photo', async () => {
    const h = await setUp();
    await h.snap('front');
    expect(h.byId('frame-front')).toBeNull();
    expect(h.byId('preview-front')).not.toBeNull();
    // The test photo is 1×1 px: too small, but sending is still allowed.
    expect(h.byId('warning-front-small')?.textContent?.trim()).toBe(h.t('scan.quality.small'));
    expect(h.byId('use-front')?.textContent?.trim()).toBe(h.t('scan.use'));

    await h.pick('back');
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeTrue();
    h.byId('use-front')!.click();
    await h.fixture.whenStable();
    expect(h.byId('use-front')).toBeNull();
    expect(h.byId('warnings-front')).not.toBeNull();
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeFalse();
  });

  it('Retake drops the photo, shows the outline again and opens the camera', async () => {
    const h = await setUp();
    await h.pick('front');
    await h.pick('back');
    const camera = spyOn(h.byId('input-front') as HTMLInputElement, 'click');
    h.byId('retake-front')!.click();
    await h.fixture.whenStable();
    expect(camera).toHaveBeenCalledTimes(1);
    expect(h.byId('preview-front')).toBeNull();
    expect(h.byId('frame-front')).not.toBeNull();
    expect(h.byId('preview-back')).not.toBeNull();
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeTrue();

    await h.snap('front');
    expect(h.byId('use-front')).not.toBeNull();
  });

  it('lays out right to left in Arabic', async () => {
    const h = await setUp();
    expect(h.el.getAttribute('dir')).toBe('rtl');
    const hints = h.byId('hints-front')!;
    expect(getComputedStyle(hints).direction).toBe('rtl');
    await h.snap('front');
    const retake = h.byId('retake-front')!.getBoundingClientRect();
    const use = h.byId('use-front')!.getBoundingClientRect();
    // Retake comes first in reading order, so it sits on the right.
    expect(retake.left).toBeGreaterThan(use.left);

    TestBed.inject(LanguageService).use('en', false);
    await h.fixture.whenStable();
    expect(h.el.getAttribute('dir')).toBe('ltr');
    expect(h.byId('retake-front')!.getBoundingClientRect().left).toBeLessThan(
      h.byId('use-front')!.getBoundingClientRect().left,
    );
  });

  it('uploads both photos with the pairing token, then shows the done screen only', async () => {
    const h = await setUp();
    await h.pick('front');
    await h.pick('back');
    h.byId('scan-send')!.click();
    await h.fixture.whenStable();

    const req = h.backend.expectOne({ method: 'POST', url: UPLOAD });
    expect(req.request.headers.get(PAIRING_TOKEN_HEADER)).toBe(PAIRING_TOKEN);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    const body = req.request.body as FormData;
    expect(body.get('front')).toEqual(jasmine.any(Blob));
    expect(body.get('back')).toEqual(jasmine.any(Blob));
    req.flush({ id: SESSION_ID, status: 'COMPLETED' });
    await h.fixture.whenStable();

    expect(h.byId('scan-done')?.textContent).toContain(h.t('scan.doneTitle'));
    expect(h.el.querySelector('img')).toBeNull();
    expect(h.byId('input-front')).toBeNull();
  });

  it('keeps no image in browser storage', async () => {
    localStorage.clear();
    sessionStorage.clear();
    const h = await setUp();
    await h.pick('front');
    await h.pick('back');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('a used pairing cannot be retried: ask the desk for a new QR', async () => {
    const h = await setUp();
    await h.pick('front');
    await h.pick('back');
    h.byId('scan-send')!.click();
    h.backend.expectOne(UPLOAD).flush(
      { status: 409, code: 'scan.pairing-used' },
      {
        status: 409,
        statusText: 'Conflict',
        headers: { 'Content-Type': 'application/problem+json' },
      },
    );
    await h.fixture.whenStable();
    expect(h.byId('scan-problem')?.textContent?.trim()).toBe(h.t('errors.scan.pairing-used'));
    expect(h.byId('scan-send')).toBeNull();
    expect(h.byId('preview-front')).toBeNull();
  });

  it('scanning unavailable says the desk can type the details, with no retake advice', async () => {
    const h = await setUp();
    await h.pick('front');
    await h.pick('back');
    h.byId('scan-send')!.click();
    h.backend.expectOne(UPLOAD).flush(
      { status: 503, code: 'scan.ocr-unavailable' },
      {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'application/problem+json' },
      },
    );
    await h.fixture.whenStable();
    const text = h.byId('scan-problem')?.textContent?.trim();
    expect(text).toBe(h.t('errors.scan.ocr-unavailable'));
    expect(text).not.toBe('errors.scan.ocr-unavailable');
    expect(h.byId('scan-send')).toBeNull();
    expect(h.byId('preview-front')).toBeNull();
  });

  function flushCardNotFound(h: Awaited<ReturnType<typeof setUp>>, errors?: object[]) {
    h.backend.expectOne(UPLOAD).flush(
      { status: 422, code: 'ocr.card-not-found', ...(errors ? { errors } : {}) },
      {
        status: 422,
        statusText: 'Unprocessable Entity',
        headers: { 'Content-Type': 'application/problem+json' },
      },
    );
  }

  it('no card found in the photos: says how, and both sides must be retaken', async () => {
    const h = await setUp();
    await h.pick('front');
    await h.pick('back');
    h.byId('scan-send')!.click();
    flushCardNotFound(h);
    await h.fixture.whenStable();

    const text = h.byId('scan-problem')?.textContent?.trim();
    expect(text).toBe(h.t('errors.ocr.card-not-found'));
    expect(text).not.toBe('errors.ocr.card-not-found');
    for (const side of ['front', 'back']) {
      expect(h.byId(`preview-${side}`)).not.toBeNull();
      expect(h.byId(`retake-${side}`)).not.toBeNull();
      expect(h.byId(`use-${side}`)).toBeNull();
    }
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeTrue();

    for (const side of ['front', 'back'] as const) {
      h.byId(`retake-${side}`)!.click();
      await h.fixture.whenStable();
      expect(h.byId(`frame-${side}`)).not.toBeNull();
      await h.pick(side);
    }
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeFalse();
  });

  it('no card found on the side the problem names: only that side is retaken', async () => {
    const h = await setUp();
    await h.pick('front');
    await h.pick('back');
    h.byId('scan-send')!.click();
    flushCardNotFound(h, [{ field: 'back', code: 'ocr.card-not-found' }]);
    await h.fixture.whenStable();

    expect(h.byId('scan-problem')?.textContent?.trim()).toBe(h.t('errors.ocr.card-not-found'));
    expect(h.byId('use-back')).toBeNull();
    expect(h.byId('retake-back')).not.toBeNull();
    expect(h.byId('use-front')).toBeNull(); // still accepted
    expect(h.byId('preview-front')).not.toBeNull();
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeTrue();

    h.byId('retake-back')!.click();
    await h.fixture.whenStable();
    await h.pick('back');
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeFalse();
  });

  it('a network error keeps the photos to try again', async () => {
    const h = await setUp();
    await h.pick('front');
    await h.pick('back');
    h.byId('scan-send')!.click();
    h.backend.expectOne(UPLOAD).error(new ProgressEvent('error'), { status: 0 });
    await h.fixture.whenStable();
    expect(h.byId('scan-problem')?.textContent?.trim()).toBe(h.t('scan.network'));
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeFalse();
    expect(h.byId('preview-front')).not.toBeNull();
  });
});
