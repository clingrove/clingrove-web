import { Translation } from '@jsverse/transloco';

import { Language } from './languages';

/** Keys shared by every Clingrove app. App files override them on conflict. */
export const SHARED_TRANSLATIONS: Record<Language, Translation> = {
  ar: {
    common: {
      language: {
        switch: 'English',
        current: 'العربية',
      },
      auth: {
        logout: 'تسجيل الخروج',
      },
    },
  },
  en: {
    common: {
      language: {
        switch: 'العربية',
        current: 'English',
      },
      auth: {
        logout: 'Log out',
      },
    },
  },
};
