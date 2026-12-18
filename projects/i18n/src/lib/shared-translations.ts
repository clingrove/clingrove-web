import { Translation } from '@jsverse/transloco';

import { Language } from './languages';

/** Keys shared by every Clingrove app. App files override them on conflict. */
export const SHARED_TRANSLATIONS: Record<Language, Translation> = {
  ar: {
    common: {
      language: {
        switch: 'English',
        current: 'العربية',
        label: 'اللغة',
      },
      brand: {
        logoAlt: 'كلينغروف',
      },
      auth: {
        logout: 'تسجيل الخروج',
        accountMenu: 'قائمة الحساب',
      },
      actions: {
        close: 'إغلاق',
      },
      menu: {
        label: 'القائمة الرئيسية',
        toggle: 'إظهار القائمة أو إخفاؤها',
        soon: 'قريبًا',
      },
      empty: {
        title: 'لا توجد بيانات بعد',
      },
      loading: 'جارٍ التحميل',
      pagination: {
        label: 'التنقّل بين الصفحات',
        previous: 'السابق',
        next: 'التالي',
        page: 'صفحة {{page}} من {{pages}}',
        total: 'الإجمالي: {{total}}',
        size: 'لكل صفحة',
      },
      errors: {
        network: 'تعذّر الاتصال بالخادم. تحقّق من الاتصال وحاول مرة أخرى.',
        server: 'حدث خطأ غير متوقع في الخادم. حاول مرة أخرى لاحقًا.',
        correlationId: 'رقم المرجع',
      },
    },
  },
  en: {
    common: {
      language: {
        switch: 'العربية',
        current: 'English',
        label: 'Language',
      },
      brand: {
        logoAlt: 'Clingrove',
      },
      auth: {
        logout: 'Log out',
        accountMenu: 'Account menu',
      },
      actions: {
        close: 'Close',
      },
      menu: {
        label: 'Main menu',
        toggle: 'Show or hide the menu',
        soon: 'Soon',
      },
      empty: {
        title: 'Nothing here yet',
      },
      loading: 'Loading',
      pagination: {
        label: 'Pagination',
        previous: 'Previous',
        next: 'Next',
        page: 'Page {{page}} of {{pages}}',
        total: 'Total: {{total}}',
        size: 'Per page',
      },
      errors: {
        network: 'Could not reach the server. Check your connection and try again.',
        server: 'Something went wrong on the server. Please try again later.',
        correlationId: 'Reference',
      },
    },
  },
};
