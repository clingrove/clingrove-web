import { click, type } from '../../admin/admin-testing';
import { MINOR_NID, choose, errorOf, setUpRegister, testId } from './register-testing';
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

  it('an adult needs an emergency contact', async () => {
    const { fixture, el, t } = await setUpRegister(StepContact);
    type(el, 'mobile', '01001234567');
    choose(el, 'address.governorateCode', 'ALX');
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(testId(el, 'contacts-error')?.textContent?.trim()).toBe(
      t('errors.patient.emergency-contact-required'),
    );

    click(el, 'add-contact');
    await fixture.whenStable();
    type(el, 'emergencyContacts[0].name', 'أحمد علي');
    type(el, 'emergencyContacts[0].relationship', 'أخ');
    type(el, 'emergencyContacts[0].mobile', '01112345678');
    expect(fixture.componentInstance.validate()).toBeTrue();

    click(el, 'remove-contact');
    expect(fixture.componentInstance.validate()).toBeFalse();
  });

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
