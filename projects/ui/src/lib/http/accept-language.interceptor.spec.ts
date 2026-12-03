import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';

import { acceptLanguageInterceptor } from './accept-language.interceptor';

describe('acceptLanguageInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let transloco: TranslocoService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: {}, en: {} },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: 'ar' },
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([acceptLanguageInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    transloco = TestBed.inject(TranslocoService);
  });

  afterEach(() => backend.verify());

  it('sends the active language (ar) to /api/', () => {
    http.get('/api/x').subscribe();
    const req = backend.expectOne('/api/x');
    expect(req.request.headers.get('Accept-Language')).toBe('ar');
    req.flush({});
  });

  it('follows a language switch to en', () => {
    transloco.setActiveLang('en');
    http.post('/api/x', {}).subscribe();
    const req = backend.expectOne('/api/x');
    expect(req.request.headers.get('Accept-Language')).toBe('en');
    req.flush({});
  });

  it('leaves other URLs alone', () => {
    http.get('https://other.example/api/x').subscribe();
    http.get('/assets/i18n/ar.json').subscribe();
    expect(
      backend.expectOne('https://other.example/api/x').request.headers.has('Accept-Language'),
    ).toBeFalse();
    expect(
      backend.expectOne('/assets/i18n/ar.json').request.headers.has('Accept-Language'),
    ).toBeFalse();
  });
});
