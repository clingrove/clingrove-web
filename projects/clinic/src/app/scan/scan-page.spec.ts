import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';
import { problemDetailsInterceptor } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { translocoTesting } from '../testing';
import { PAIRING_TOKEN_HEADER, SCAN_SESSIONS_API, sessionIdOf } from './scan-api';
import {
  CAMERA_ACCESS,
  CAMERA_CONSTRAINTS,
  CARD_ASPECT,
  CROP_MARGIN,
  CameraAccess,
  ScanPage,
  cardCrop,
  frameRect,
} from './scan-page';
import { PAIRING_TOKEN, SESSION_ID, pngFile, waitFor } from './scan-testing';

const UPLOAD = `${SCAN_SESSIONS_API}/${SESSION_ID}/upload`;

/** No live camera (plain HTTP): Take photo opens the native camera input. */
const INSECURE: CameraAccess = { secure: false };

/** Streams opened by the fake cameras, and the timers painting them. */
let streams: MediaStream[] = [];
let painters: number[] = [];

/** A live video stream of a grey "photo" with a light card in it (a canvas capture). */
function fakeStream(width: number, height: number): MediaStream {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  let tick = 0;
  const paint = () => {
    ctx.fillStyle = '#334';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = tick++ % 2 ? '#eee' : '#ededed';
    ctx.fillRect(width * 0.1, height * 0.35, width * 0.8, height * 0.3);
  };
  paint();
  painters.push(setInterval(paint, 30) as unknown as number);
  const stream = canvas.captureStream(30);
  streams.push(stream);
  return stream;
}

/** A secure page with a rear camera giving a `width` × `height` picture (phone portrait). */
function liveCamera(width = 1080, height = 1920) {
  return {
    secure: true,
    getUserMedia: jasmine
      .createSpy('getUserMedia')
      .and.callFake(() => Promise.resolve(fakeStream(width, height))),
  };
}

/** A secure page whose camera fails with `name` (NotAllowedError, NotFoundError, …). */
function failingCamera(name: string) {
  return {
    secure: true,
    getUserMedia: jasmine
      .createSpy('getUserMedia')
      .and.callFake(() => Promise.reject(new DOMException('camera', name))),
  };
}

function ended(stream: MediaStream): boolean {
  return stream.getTracks().every((track) => track.readyState === 'ended');
}

async function setUp(token = PAIRING_TOKEN, camera: CameraAccess = INSECURE) {
  TestBed.configureTestingModule({
    imports: [ScanPage, translocoTesting()],
    providers: [
      { provide: CAMERA_ACCESS, useValue: camera },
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
    /** Taps Take photo and waits for the live camera with its frame. */
    async openLive(side: 'front' | 'back') {
      byId(`take-${side}`)!.click();
      await waitFor(() => {
        fixture.detectChanges();
        const capture = byId(`capture-${side}`) as HTMLButtonElement | null;
        return !!capture && !capture.disabled;
      });
    },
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
  afterEach(() => {
    painters.forEach((timer) => clearInterval(timer));
    streams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
    painters = [];
    streams = [];
  });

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
        h.t('scan.hints.frame'),
        h.t('scan.hints.flat'),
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
  describe('card crop', () => {
    it('the frame is CARD_ASPECT, centred, 85 % of the width', () => {
      const frame = frameRect(1080, 1920);
      expect(frame.width).toBeCloseTo(918, 6);
      expect(frame.width / frame.height).toBeCloseTo(CARD_ASPECT, 6);
      expect(frame.x).toBeCloseTo(81, 6);
      expect(frame.y + frame.height / 2).toBeCloseTo(960, 6);
    });

    it('a wide picture gets a frame of 85 % of its height', () => {
      const frame = frameRect(1920, 1080);
      expect(frame.height).toBeCloseTo(918, 6);
      expect(frame.width).toBeCloseTo(918 * CARD_ASPECT, 6);
      expect(frame.x + frame.width / 2).toBeCloseTo(960, 6);
    });

    it('crops the frame plus 12 % on each side, clamped to the picture', () => {
      const frame = frameRect(1080, 1920);
      const crop = cardCrop(1080, 1920);
      // 12 % of 918 px is wider than the 81 px beside the frame: clamped to the full width.
      expect(crop.x).toBe(0);
      expect(crop.width).toBe(1080);
      expect(crop.y).toBe(Math.round(frame.y - frame.height * CROP_MARGIN));
      expect(crop.height).toBe(718);
      expect(cardCrop(1920, 1080)).toEqual({ x: 58, y: 0, width: 1804, height: 1080 });
      expect(cardCrop(1600, 1200)).toEqual({ x: 0, y: 68, width: 1600, height: 1064 });
    });
  });

  describe('live camera', () => {
    it('opens the rear camera with the card frame, darkened surround and hints', async () => {
      const camera = liveCamera();
      const h = await setUp(PAIRING_TOKEN, camera);
      await h.openLive('front');

      expect(camera.getUserMedia).toHaveBeenCalledOnceWith(CAMERA_CONSTRAINTS);
      const video = CAMERA_CONSTRAINTS.video as MediaTrackConstraints;
      expect(video.facingMode).toEqual({ ideal: 'environment' });
      expect(video.width).toEqual({ ideal: 1920 });

      expect(h.byId('frame-front')).toBeNull();
      expect(h.byId('camera-front')?.getAttribute('aria-label')).toBe(h.t('scan.cameraLabel'));
      const player = h.byId('camera-video') as HTMLVideoElement;
      expect(player.srcObject).toBe(streams[0]);
      const frame = h.byId('camera-frame')!;
      const box = frame.getBoundingClientRect();
      const videoBox = player.getBoundingClientRect();
      expect(box.width / box.height).toBeCloseTo(CARD_ASPECT, 1);
      expect(box.width / videoBox.width).toBeCloseTo(0.85, 2);
      expect(getComputedStyle(frame).boxShadow).toContain('0.55');
      const hints = Array.from(h.byId('hints-front')!.querySelectorAll('li'), (li) =>
        li.textContent?.trim(),
      );
      expect(hints).toEqual([
        h.t('scan.hints.frame'),
        h.t('scan.hints.flat'),
        h.t('scan.hints.glare'),
      ]);
      expect(h.byId('camera-back')).toBeNull();
      expect(h.byId('take-back')).not.toBeNull();
    });

    it('Capture keeps the frame plus margin, shows the preview and stops the camera', async () => {
      const h = await setUp(PAIRING_TOKEN, liveCamera(1080, 1920));
      await h.openLive('front');
      h.byId('capture-front')!.click();
      await waitFor(() => {
        h.fixture.detectChanges();
        const img = h.byId('preview-front') as HTMLImageElement | null;
        return !!img && img.complete && img.naturalWidth > 0;
      });

      const img = h.byId('preview-front') as HTMLImageElement;
      expect(img.src).toMatch(/^blob:/);
      expect(img.naturalWidth).toBe(1080);
      expect(img.naturalHeight).toBe(cardCrop(1080, 1920).height);
      expect(ended(streams[0])).toBeTrue();
      expect(h.byId('camera-video')).toBeNull();
      expect(h.byId('use-front')).not.toBeNull();
      expect(h.byId('retake-front')).not.toBeNull();
    });

    it('a large frame is scaled down to the usual 1600 px', async () => {
      const h = await setUp(PAIRING_TOKEN, liveCamera(1920, 1080));
      await h.openLive('back');
      h.byId('capture-back')!.click();
      await waitFor(() => {
        h.fixture.detectChanges();
        const img = h.byId('preview-back') as HTMLImageElement | null;
        return !!img && img.complete && img.naturalWidth > 0;
      });
      const img = h.byId('preview-back') as HTMLImageElement;
      // Crop 1804 × 1080, then MAX_EDGE 1600.
      expect(img.naturalWidth).toBe(1600);
      expect(img.naturalHeight).toBe(Math.round((1080 * 1600) / 1804));
    });

    it('Retake opens the live camera again', async () => {
      const camera = liveCamera();
      const h = await setUp(PAIRING_TOKEN, camera);
      await h.openLive('front');
      h.byId('capture-front')!.click();
      await waitFor(() => {
        h.fixture.detectChanges();
        return h.byId('retake-front') !== null;
      });
      h.byId('retake-front')!.click();
      await waitFor(() => {
        h.fixture.detectChanges();
        return h.byId('camera-front') !== null;
      });
      expect(camera.getUserMedia).toHaveBeenCalledTimes(2);
      expect(h.byId('preview-front')).toBeNull();
    });

    it('Cancel stops the camera and shows the outline again', async () => {
      const h = await setUp(PAIRING_TOKEN, liveCamera());
      await h.openLive('front');
      h.byId('cancel-front')!.click();
      await h.fixture.whenStable();
      expect(ended(streams[0])).toBeTrue();
      expect(h.byId('camera-front')).toBeNull();
      expect(h.byId('frame-front')).not.toBeNull();
    });

    it('stops the camera when the page closes', async () => {
      const h = await setUp(PAIRING_TOKEN, liveCamera());
      await h.openLive('front');
      h.fixture.destroy();
      expect(ended(streams[0])).toBeTrue();
    });

    it('stops the camera when the page is hidden', async () => {
      const h = await setUp(PAIRING_TOKEN, liveCamera());
      await h.openLive('front');
      spyOnProperty(document, 'visibilityState', 'get').and.returnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      await h.fixture.whenStable();
      expect(ended(streams[0])).toBeTrue();
      expect(h.byId('camera-front')).toBeNull();
      expect(h.byId('take-front')).not.toBeNull();
    });

    it('opening the camera for the other side stops the first one', async () => {
      const h = await setUp(PAIRING_TOKEN, liveCamera());
      await h.openLive('front');
      h.byId('take-back')!.click();
      await waitFor(() => {
        h.fixture.detectChanges();
        return h.byId('camera-back') !== null;
      });
      expect(ended(streams[0])).toBeTrue();
      expect(h.byId('camera-front')).toBeNull();
    });

    it('lays out the live camera right to left in Arabic', async () => {
      const h = await setUp(PAIRING_TOKEN, liveCamera());
      await h.openLive('front');
      expect(getComputedStyle(h.byId('hints-front')!).direction).toBe('rtl');
      const frame = h.byId('camera-frame')!.getBoundingClientRect();
      const video = h.byId('camera-video')!.getBoundingClientRect();
      expect(frame.left + frame.width / 2).toBeCloseTo(video.left + video.width / 2, 0);
      const capture = h.byId('capture-front')!.getBoundingClientRect();
      const cancel = h.byId('cancel-front')!.getBoundingClientRect();
      // Capture comes first in reading order, so it sits on the right.
      expect(capture.left).toBeGreaterThan(cancel.left);

      TestBed.inject(LanguageService).use('en', false);
      await h.fixture.whenStable();
      expect(h.byId('capture-front')!.getBoundingClientRect().left).toBeLessThan(
        h.byId('cancel-front')!.getBoundingClientRect().left,
      );
      const enFrame = h.byId('camera-frame')!.getBoundingClientRect();
      const enVideo = h.byId('camera-video')!.getBoundingClientRect();
      expect(enFrame.left + enFrame.width / 2).toBeCloseTo(enVideo.left + enVideo.width / 2, 0);
    });
  });

  describe('native camera fallback', () => {
    for (const [name, camera] of [
      ['insecure', { secure: false, getUserMedia: jasmine.createSpy('getUserMedia') }],
      ['unsupported', { secure: true }],
    ] as const) {
      it(`${name}: Take photo opens the native camera, with a one-line reason`, async () => {
        const h = await setUp(PAIRING_TOKEN, camera);
        const input = spyOn(h.byId('input-front') as HTMLInputElement, 'click');
        h.byId('take-front')!.click();
        await h.fixture.whenStable();
        expect(input).toHaveBeenCalledTimes(1);
        if ('getUserMedia' in camera) {
          expect(camera.getUserMedia).not.toHaveBeenCalled();
        }
        expect(h.byId('camera-fallback')?.textContent?.trim()).toBe(h.t(`scan.fallback.${name}`));
        expect(h.byId('camera-front')).toBeNull();
        expect(h.byId('frame-front')).not.toBeNull();
      });
    }

    for (const [error, reason] of [
      ['NotAllowedError', 'denied'],
      ['NotFoundError', 'noCamera'],
      ['NotReadableError', 'failed'],
    ]) {
      it(`${error}: says why, then Take photo opens the native camera`, async () => {
        const camera = failingCamera(error);
        const h = await setUp(PAIRING_TOKEN, camera);
        const input = spyOn(h.byId('input-front') as HTMLInputElement, 'click');
        h.byId('take-front')!.click();
        await waitFor(() => {
          h.fixture.detectChanges();
          return h.byId('camera-fallback') !== null;
        });
        expect(h.byId('camera-fallback')!.textContent?.trim()).toBe(h.t(`scan.fallback.${reason}`));
        expect(h.byId('camera-front')).toBeNull();
        expect(input).not.toHaveBeenCalled();

        h.byId('take-front')!.click();
        await h.fixture.whenStable();
        expect(input).toHaveBeenCalledTimes(1);
        expect(camera.getUserMedia).toHaveBeenCalledTimes(1);
      });
    }

    it('the fallback photo goes through the same preview and checks', async () => {
      const h = await setUp(PAIRING_TOKEN, failingCamera('NotAllowedError'));
      h.byId('take-front')!.click();
      await waitFor(() => {
        h.fixture.detectChanges();
        return h.byId('camera-fallback') !== null;
      });
      await h.snap('front');
      expect(h.byId('warning-front-small')).not.toBeNull();
      expect(h.byId('use-front')).not.toBeNull();
    });
  });
});
