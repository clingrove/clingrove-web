import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService } from '@clingrove/auth';
import { SHARED_TRANSLATIONS } from '@clingrove/i18n';

import ar from '../../../public/assets/i18n/ar.json';
import en from '../../../public/assets/i18n/en.json';
import { Home } from './home';

describe('Home', () => {
  beforeEach(() => {
    localStorage.removeItem('clingrove.lang');
    TestBed.configureTestingModule({
      imports: [
        Home,
        TranslocoTestingModule.forRoot({
          langs: {
            ar: { ...SHARED_TRANSLATIONS.ar, ...ar },
            en: { ...SHARED_TRANSLATIONS.en, ...en },
          },
          translocoConfig: {
            availableLangs: ['ar', 'en'],
            defaultLang: 'ar',
            reRenderOnLangChange: true,
          },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: AuthService,
          useValue: { user: signal({ fullName: 'Org Admin A' }), logout: jasmine.createSpy() },
        },
      ],
    });
  });

  afterEach(() => localStorage.removeItem('clingrove.lang'));

  it('shows the Arabic title and switches to English, LTR', async () => {
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="user-name"]')?.textContent?.trim()).toBe('Org Admin A');
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('منصة كلينغروف');

    el.querySelector<HTMLButtonElement>('[data-testid="language"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Clingrove Platform');
    expect(document.documentElement.dir).toBe('ltr');
  });
});
