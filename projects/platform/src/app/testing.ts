import { TranslocoTestingModule } from '@jsverse/transloco';
import { SHARED_TRANSLATIONS } from '@clingrove/i18n';

import ar from '../../public/assets/i18n/ar.json';
import en from '../../public/assets/i18n/en.json';

/** Transloco with the shared and this app's real texts, Arabic first. */
export function translocoTesting() {
  return TranslocoTestingModule.forRoot({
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
  });
}
