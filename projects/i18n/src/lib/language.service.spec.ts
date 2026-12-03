import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';

import { LanguageService } from './language.service';
import { LANGUAGE_STORAGE_KEY } from './languages';

describe('LanguageService', () => {
  let service: LanguageService;
  let html: HTMLElement;

  beforeEach(() => {
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: {}, en: {} },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: 'ar' },
        }),
      ],
      providers: [provideZonelessChangeDetection()],
    });
    service = TestBed.inject(LanguageService);
    html = TestBed.inject(DOCUMENT).documentElement;
  });

  afterEach(() => localStorage.removeItem(LANGUAGE_STORAGE_KEY));

  it('defaults to Arabic, right to left', () => {
    service.init();
    expect(service.language()).toBe('ar');
    expect(html.lang).toBe('ar');
    expect(html.dir).toBe('rtl');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });

  it('switches to English, left to right, and remembers the choice', () => {
    service.init();
    service.toggle();
    expect(service.language()).toBe('en');
    expect(service.direction()).toBe('ltr');
    expect(html.dir).toBe('ltr');
    expect(TestBed.inject(TranslocoService).getActiveLang()).toBe('en');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
  });

  it('restores a stored language and ignores invalid values', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    service.init();
    expect(service.language()).toBe('en');

    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'xx');
    service.init();
    expect(service.language()).toBe('ar');
  });

  it('uses a preferred language only when no choice is saved', () => {
    service.init();
    service.usePreferred('en');
    expect(service.language()).toBe('en');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();

    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'ar');
    service.init();
    service.usePreferred('en');
    expect(service.language()).toBe('ar');

    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    service.usePreferred('fr');
    expect(service.language()).toBe('ar');
  });
});
