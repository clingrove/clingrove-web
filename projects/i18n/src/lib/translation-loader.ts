import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Translation, TranslocoLoader } from '@jsverse/transloco';
import { Observable, map } from 'rxjs';

import { isLanguage } from './languages';
import { SHARED_TRANSLATIONS } from './shared-translations';

/** Loads the app's assets/i18n/{lang}.json and merges it over the shared keys. */
@Injectable({ providedIn: 'root' })
export class ClingroveTranslationLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient);

  getTranslation(lang: string): Observable<Translation> {
    const shared = isLanguage(lang) ? SHARED_TRANSLATIONS[lang] : {};
    return this.http
      .get<Translation>(`assets/i18n/${lang}.json`)
      .pipe(
        map((app) => ({ ...shared, ...app, common: { ...shared['common'], ...app['common'] } })),
      );
  }
}
