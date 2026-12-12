import { click, type } from '../../admin/admin-testing';
import { CENTER_A } from '../patients-testing';
import { MINOR_NID, errorOf, setUpRegister, testId } from './register-testing';
import { StepConsent } from './step-consent';
import { StepCoverage } from './step-coverage';

describe('StepCoverage', () => {
  it('no coverage is self-pay and valid', async () => {
    const { fixture, el } = await setUpRegister(StepCoverage);
    expect(testId(el, 'self-pay')).not.toBeNull();
    expect(fixture.componentInstance.validate()).toBeTrue();
  });

  it('a coverage needs the payer id and member number', async () => {
    const { fixture, el, t, store } = await setUpRegister(StepCoverage);
    click(el, 'add-coverage');
    await fixture.whenStable();
    type(el, 'coverages[0].payerId', 'not-a-uuid');
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(errorOf(el, 'coverages[0].payerId')).toBe(t('errors.validation.pattern'));
    expect(errorOf(el, 'coverages[0].memberNo')).toBe(t('errors.validation.not-blank'));

    type(el, 'coverages[0].payerId', CENTER_A);
    type(el, 'coverages[0].memberNo', 'M-1');
    expect(fixture.componentInstance.validate()).toBeTrue();
    expect(store().toRequest().coverages).toEqual([
      { payerId: CENTER_A, memberNo: 'M-1', primary: true },
    ]);
  });
});

describe('StepConsent', () => {
  it('data processing consent is required; image storage is optional', async () => {
    const { fixture, el, t, store } = await setUpRegister(StepConsent);
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(testId(el, 'consent-error')?.textContent?.trim()).toBe(
      t('errors.patient.consent-required'),
    );
    click(el, 'consent-data');
    click(el, 'consent-image');
    expect(fixture.componentInstance.validate()).toBeTrue();
    expect(
      store()
        .toRequest()
        .consents.map((c) => c.type),
    ).toEqual(['DATA_PROCESSING', 'ID_IMAGE_STORAGE']);
  });

  it('the guardian gives it for a minor', async () => {
    const { fixture, el, t, store } = await setUpRegister(StepConsent);
    expect(testId(el, 'given-by')?.textContent?.trim()).toBe(
      t('patients.register.consent.byPatient'),
    );
    store().identity.patchValue({ nationalId: MINOR_NID });
    await fixture.whenStable();
    expect(testId(el, 'given-by')?.textContent?.trim()).toBe(
      t('patients.register.consent.byGuardian'),
    );
  });
});
