import { click, type } from '../../admin/admin-testing';
import { ADULT_NID, MINOR_NID, choose, errorOf, setUpRegister, testId } from './register-testing';
import { StepContact } from './step-contact';

describe('StepContact', () => {
  it('needs an Egyptian mobile and the governorate', async () => {
    const { fixture, el, t } = await setUpRegister(StepContact);
    type(el, 'mobile', '0223456789');
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(errorOf(el, 'mobile')).toBe(t('errors.validation.egyptian-mobile'));
    expect(errorOf(el, 'address.governorateCode')).toBe(t('errors.validation.not-blank'));
  });

  for (const lang of ['ar', 'en'] as const) {
    it(`an adult may have no emergency contact; labeled optional (${lang})`, async () => {
      const { fixture, el, store, useLanguage } = await setUpRegister(StepContact);
      await useLanguage(lang);
      expect(document.documentElement.dir).toBe(lang === 'ar' ? 'rtl' : 'ltr');
      expect(testId(el, 'contacts-optional')?.textContent?.trim()).toBe(
        lang === 'ar' ? '(اختياري)' : '(optional)',
      );
      store().identity.patchValue({ nationalId: ADULT_NID });
      type(el, 'mobile', '01001234567');
      choose(el, 'address.governorateCode', 'ALX');
      expect(fixture.componentInstance.validate()).toBeTrue();
      await fixture.whenStable();
      expect(testId(el, 'contacts-error')).toBeNull();
      expect(store().toRequest().emergencyContacts).toEqual([]);

      // A row added and left blank is not sent either.
      click(el, 'add-contact');
      await fixture.whenStable();
      expect(fixture.componentInstance.validate()).toBeTrue();
      expect(store().toRequest().emergencyContacts).toEqual([]);
    });

    it(`a partly filled contact needs name, relationship and mobile (${lang})`, async () => {
      const { fixture, el, t, store, useLanguage } = await setUpRegister(StepContact);
      await useLanguage(lang);
      store().identity.patchValue({ nationalId: ADULT_NID });
      type(el, 'mobile', '01001234567');
      choose(el, 'address.governorateCode', 'ALX');
      click(el, 'add-contact');
      await fixture.whenStable();
      type(el, 'emergencyContacts[0].name', 'أحمد علي');
      expect(fixture.componentInstance.validate()).toBeFalse();
      await fixture.whenStable();
      const blank = t('errors.validation.not-blank');
      expect(errorOf(el, 'emergencyContacts[0].name')).toBeNull();
      expect(errorOf(el, 'emergencyContacts[0].relationship')).toBe(blank);

      type(el, 'emergencyContacts[0].relationship', 'أخ');
      type(el, 'emergencyContacts[0].mobile', '01112345678');
      expect(fixture.componentInstance.validate()).toBeTrue();
      expect(store().toRequest().emergencyContacts).toEqual([
        { name: 'أحمد علي', relationship: 'أخ', mobile: '01112345678' },
      ]);

      // Emptying every field makes the row optional again.
      for (const field of ['name', 'relationship', 'mobile']) {
        type(el, `emergencyContacts[0].${field}`, '');
      }
      expect(fixture.componentInstance.validate()).toBeTrue();
      expect(store().toRequest().emergencyContacts).toEqual([]);
    });
  }

  it('a minor may have none', async () => {
    const { fixture, el, store } = await setUpRegister(StepContact);
    store().identity.patchValue({ nationalId: MINOR_NID });
    type(el, 'mobile', '01001234567');
    choose(el, 'address.governorateCode', 'CAI');
    expect(fixture.componentInstance.validate()).toBeTrue();
  });

  it('labels governorates in the active language', async () => {
    const { el, useLanguage } = await setUpRegister(StepContact);
    const label = () =>
      el.querySelector('select[name="address.governorateCode"] option[value="CAI"]')?.textContent;
    expect(label()?.trim()).toBe('القاهرة');
    await useLanguage('en');
    expect(label()?.trim()).toBe('Cairo');
  });
});
