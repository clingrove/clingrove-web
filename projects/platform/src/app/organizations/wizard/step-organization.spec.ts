import { StepOrganization } from './step-organization';
import { renderStep, errorOf, type } from './wizard-testing';

describe('StepOrganization', () => {
  it('shows no errors before the user touches anything', async () => {
    const { el } = await renderStep(StepOrganization);
    expect(el.querySelector('[data-testid="input-error"]')).toBeNull();
  });

  it('marks every required field when Next is pressed on an empty step', async () => {
    const { fixture, el, t } = await renderStep(StepOrganization);
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    const required = t('errors.validation.not-blank');
    for (const field of [
      'organization.legalNameAr',
      'organization.legalNameEn',
      'organization.commercialRegistrationNo',
      'organization.taxRegistrationNo',
      'organization.city',
      'organization.address',
      'organization.phone',
      'organization.email',
      'organization.representative.nameAr',
      'organization.representative.nameEn',
      'organization.representative.mobile',
      'organization.governorateCode',
    ]) {
      expect(errorOf(el, field)).withContext(field).toBe(required);
    }
    // Optional fields stay quiet.
    expect(errorOf(el, 'organization.etaActivityCode')).toBeNull();
    expect(errorOf(el, 'organization.representative.email')).toBeNull();
  });

  it('applies the server rules: CR, tax no., ETA code, phones, email, expiry', async () => {
    const { fixture, el, t } = await renderStep(StepOrganization);
    type(el, 'organization.commercialRegistrationNo', '12A');
    type(el, 'organization.taxRegistrationNo', '12345678');
    type(el, 'organization.etaActivityCode', '1234567');
    type(el, 'organization.phone', '12345');
    type(el, 'organization.representative.mobile', '0223456789');
    type(el, 'organization.email', 'not-an-email');
    type(el, 'organization.facilityLicenseExpiry', '2000-01-01');
    type(el, 'organization.legalNameEn', 'x'.repeat(201));
    await fixture.whenStable();

    expect(errorOf(el, 'organization.commercialRegistrationNo')).toBe(
      t('errors.validation.cr-number'),
    );
    expect(errorOf(el, 'organization.taxRegistrationNo')).toBe(t('errors.validation.tax-number'));
    expect(errorOf(el, 'organization.etaActivityCode')).toBe(
      t('errors.validation.eta-activity-code'),
    );
    expect(errorOf(el, 'organization.phone')).toBe(t('errors.validation.egyptian-phone'));
    // A landline is a phone but not a mobile.
    expect(errorOf(el, 'organization.representative.mobile')).toBe(
      t('errors.validation.egyptian-mobile'),
    );
    expect(errorOf(el, 'organization.email')).toBe(t('errors.validation.email'));
    expect(errorOf(el, 'organization.facilityLicenseExpiry')).toBe(
      t('errors.validation.date-in-past'),
    );
    expect(errorOf(el, 'organization.legalNameEn')).toBe(t('errors.validation.size'));
  });

  it('accepts valid data, including +20 mobiles and landlines', async () => {
    const { fixture, el, store } = await renderStep(StepOrganization);
    type(el, 'organization.legalNameAr', 'مؤسسة أ');
    type(el, 'organization.legalNameEn', 'A');
    type(el, 'organization.commercialRegistrationNo', '123456789012');
    type(el, 'organization.taxRegistrationNo', '123456789');
    type(el, 'organization.city', 'القاهرة');
    type(el, 'organization.address', 'شارع 1');
    type(el, 'organization.phone', '0223456789');
    type(el, 'organization.email', 'info@a.example');
    type(el, 'organization.representative.nameAr', 'أحمد');
    type(el, 'organization.representative.nameEn', 'Ahmed');
    type(el, 'organization.representative.mobile', '+20 100 123 4567');
    store.organization.controls.governorateCode.setValue('CAI');
    expect(fixture.componentInstance.validate()).toBeTrue();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="input-error"]')).toBeNull();
  });

  it('shows Arabic and English names side by side with their own direction', async () => {
    const { el } = await renderStep(StepOrganization);
    const ar = el.querySelector('input[name="organization.legalNameAr"]');
    const en = el.querySelector('input[name="organization.legalNameEn"]');
    expect(ar?.getAttribute('dir')).toBe('rtl');
    expect(en?.getAttribute('dir')).toBe('ltr');
    expect(ar?.closest('clg-bilingual-field')).toBe(en?.closest('clg-bilingual-field') ?? null);
  });
});
