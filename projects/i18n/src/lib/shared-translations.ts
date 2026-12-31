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
        save: 'حفظ',
        cancel: 'إلغاء',
        edit: 'تعديل',
      },
      choose: 'اختر…',
      multiSelect: {
        selectAll: 'تحديد الكل',
        count: '{{selected}} من {{total}}',
      },
      status: {
        active: 'نشط',
        inactive: 'غير نشط',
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
        stale: 'عدّل شخص آخر هذه البيانات أثناء تعديلك. تم تحميل أحدث نسخة؛ راجعها وحاول مرة أخرى.',
      },
      orgSetup: {
        specialties: {
          enableFromList: 'تفعيل من القائمة',
          enableChosen: 'تفعيل ({{n}})',
          catalogDone: 'كل تخصصات القائمة موجودة لديك بالفعل.',
          addCustom: 'إضافة تخصص خاص',
          rename: 'إعادة تسمية',
        },
        centers: {
          noSpecialties: 'لا توجد تخصصات نشطة. فعّل تخصصًا أولًا.',
          sections: {
            center: 'المركز',
            license: 'التراخيص والتسجيل',
            location: 'الموقع والتواصل',
          },
        },
        fields: {
          governorate: 'المحافظة',
          city: 'المدينة',
          address: 'العنوان',
          phone: 'الهاتف',
          centerName: 'اسم المركز',
          mohLicenseNo: 'رقم ترخيص وزارة الصحة',
          mohLicenseExpiry: 'تاريخ انتهاء الترخيص',
          etaBranchCode: 'كود الفرع لدى مصلحة الضرائب (اختياري)',
          centerSpecialties: 'التخصصات المتاحة',
          specialtyName: 'اسم التخصص',
        },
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
        save: 'Save',
        cancel: 'Cancel',
        edit: 'Edit',
      },
      choose: 'Choose…',
      multiSelect: {
        selectAll: 'Select all',
        count: '{{selected}} of {{total}}',
      },
      status: {
        active: 'Active',
        inactive: 'Inactive',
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
        stale:
          'Someone else changed this while you were editing. The latest version was loaded; check it and try again.',
      },
      orgSetup: {
        specialties: {
          enableFromList: 'Enable from list',
          enableChosen: 'Enable ({{n}})',
          catalogDone: 'Every catalog specialty is already in your list.',
          addCustom: 'Add custom',
          rename: 'Rename',
        },
        centers: {
          noSpecialties: 'No active specialties. Enable a specialty first.',
          sections: {
            center: 'Center',
            license: 'Licenses and registration',
            location: 'Location and contact',
          },
        },
        fields: {
          governorate: 'Governorate',
          city: 'City',
          address: 'Address',
          phone: 'Phone',
          centerName: 'Center name',
          mohLicenseNo: 'Ministry of Health license no.',
          mohLicenseExpiry: 'License expiry',
          etaBranchCode: 'ETA branch code (optional)',
          centerSpecialties: 'Specialties offered',
          specialtyName: 'Specialty name',
        },
      },
    },
  },
};
