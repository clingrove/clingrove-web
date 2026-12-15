import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';
import { problemDetailsInterceptor } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { translocoTesting } from '../testing';
import { PAIRING_TOKEN_HEADER, SCAN_SESSIONS_API, sessionIdOf } from './scan-api';
import { ScanPage } from './scan-page';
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
    async pick(side: 'front' | 'back') {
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
    expect(h.byId('take-front')?.textContent?.trim()).toBe(h.t('scan.retake'));
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeTrue();
    await h.pick('back');
    expect((h.byId('scan-send') as HTMLButtonElement).disabled).toBeFalse();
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
