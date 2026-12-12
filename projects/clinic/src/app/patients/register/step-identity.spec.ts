import { TestBed } from '@angular/core/testing';

import { type } from '../../admin/admin-testing';
import { CENTER_A, CENTER_B } from '../patients-testing';
import { ADULT_NID, MINOR_NID, choose, errorOf, setUpRegister, testId } from './register-testing';
import { StepIdentity } from './step-identity';

describe('StepIdentity', () => {
  it('checks the National ID in the browser and shows what it gives', async () => {
    const { fixture, el, t } = await setUpRegister(StepIdentity);
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(errorOf(el, 'identity.number')).toBe(t('errors.validation.not-blank'));

    type(el, 'identity.number', '29001159901234');
    await fixture.whenStable();
    expect(errorOf(el, 'identity.number')).toBe(t('errors.validation.national-id-governorate'));

    type(el, 'identity.number', '٢٩٠٠١١٥٠١٠١٢٣٤');
    await fixture.whenStable();
    expect(errorOf(el, 'identity.number')).toBeNull();
    expect(testId(el, 'nid-facts')?.textContent).toContain('1990-01-15');
    expect(fixture.componentInstance.validate()).toBeTrue();
  });

  it('marks a minor National ID', async () => {
    const { fixture, el, t } = await setUpRegister(StepIdentity);
    type(el, 'identity.number', MINOR_NID);
    await fixture.whenStable();
    expect(testId(el, 'nid-facts')?.textContent).toContain(t('patients.register.identity.minor'));
  });

  it('a passport needs a non-Egyptian nationality', async () => {
    const { fixture, el, t, store } = await setUpRegister(StepIdentity);
    choose(el, 'identity.kind', 'PASSPORT');
    await fixture.whenStable();
    type(el, 'identity.number', 'A1');
    choose(el, 'nationality', 'EG');
    await fixture.whenStable();
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(errorOf(el, 'identity.number')).toBe(t('errors.patient.passport-invalid'));
    expect(errorOf(el, 'nationality')).toBe(t('errors.patient.passport-nationality-required'));

    type(el, 'identity.number', 'P1234567');
    choose(el, 'nationality', 'SD');
    expect(fixture.componentInstance.validate()).toBeTrue();
    expect(store().identity.controls.nationalId.disabled).toBeTrue();
  });

  it('a child without ID has no number; nationality defaults to Egyptian', async () => {
    const { fixture, el, store } = await setUpRegister(StepIdentity);
    choose(el, 'identity.kind', 'NO_ID_MINOR');
    await fixture.whenStable();
    expect(el.querySelector('[name="identity.number"]')).toBeNull();
    expect(testId(el, 'no-id-hint')).not.toBeNull();
    expect(store().identity.controls.nationality.value).toBe('EG');
    expect(fixture.componentInstance.validate()).toBeTrue();
  });

  it('leaves a Scan ID slot for the scan task', async () => {
    const { el, t } = await setUpRegister(StepIdentity);
    const scan = testId(el, 'scan-id') as HTMLButtonElement;
    expect(scan.textContent?.trim()).toBe(t('patients.register.identity.scan'));
    expect(scan.disabled).toBeTrue();
  });

  it('asks for the center only with several', async () => {
    let h = await setUpRegister(StepIdentity, { centerIds: [CENTER_A] });
    expect(testId(h.el, 'center-select')).toBeNull();
    TestBed.resetTestingModule();
    h = await setUpRegister(StepIdentity, { centerIds: [CENTER_A, CENTER_B] });
    expect(testId(h.el, 'center-select')).not.toBeNull();
    type(h.el, 'identity.number', ADULT_NID);
    expect(h.fixture.componentInstance.validate()).toBeFalse();
    choose(h.el, 'centerId', CENTER_B);
    expect(h.fixture.componentInstance.validate()).toBeTrue();
  });

  it('renders in English, left to right for the number', async () => {
    const { el, t, useLanguage } = await setUpRegister(StepIdentity);
    await useLanguage('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(el.textContent).toContain(t('patients.register.identity.type'));
    expect(el.querySelector('[name="identity.number"]')?.getAttribute('dir')).toBe('ltr');
  });
});
