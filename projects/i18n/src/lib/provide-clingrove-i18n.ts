import {
  EnvironmentProviders,
  inject,
  isDevMode,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import { provideTransloco } from '@jsverse/transloco';

import { LanguageService } from './language.service';
import { DEFAULT_LANGUAGE, LANGUAGES } from './languages';
import { ClingroveTranslationLoader } from './translation-loader';

/**
 * Wires Transloco for a Clingrove app: Arabic by default, English available,
 * translations from assets/i18n/{lang}.json merged with the shared keys.
 * Requires provideHttpClient() in the app.
 */
export function provideClingroveI18n(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideTransloco({
      config: {
        availableLangs: [...LANGUAGES],
        defaultLang: DEFAULT_LANGUAGE,
        fallbackLang: DEFAULT_LANGUAGE,
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: ClingroveTranslationLoader,
    }),
    provideAppInitializer(() => inject(LanguageService).init()),
  ]);
}
