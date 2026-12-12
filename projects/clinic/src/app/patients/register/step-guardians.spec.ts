import { click, type } from '../../admin/admin-testing';
import {
  GUARDIAN_NID,
  MINOR_NID,
  choose,
  errorOf,
  setUpRegister,
  testId,
} from './register-testing';
import { StepGuardians } from './step-guardians';

async function render() {
  const h = await setUpRegister(StepGuardians);
  h.store().identity.patchValue({ nationalId: MINOR_NID });
  await h.fixture.whenStable();
  return h;
}

describe('StepGuardians', () => {
  it('starts with one guardian card, the primary one', async () => {
    const { el, t } = await render();
    expect(el.querySelectorAll('[data-testid="guardian"]').length).toBe(1);
    expect(el.textContent).toContain(t('patients.register.guardians.primary'));
  });

  it('a guardian must be an adult with a valid ID', async () => {
    const { fixture, el, t } = await render();
    choose(el, 'guardians[0].relationship', 'MOTHER');
    type(el, 'guardians[0].nameAr', 'منى أحمد');
    type(el, 'guardians[0].mobile', '01012345678');
    type(el, 'guardians[0].idNumber', MINOR_NID);
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(errorOf(el, 'guardians[0].idNumber')).toBe(t('errors.patient.guardian-not-adult'));

    type(el, 'guardians[0].idNumber', GUARDIAN_NID);
    expect(fixture.componentInstance.validate()).toBeTrue();
  });

  it('"Other" needs a note; a passport needs country and an adult birth date', async () => {
    const { fixture, el, t } = await render();
    choose(el, 'guardians[0].relationship', 'OTHER');
    await fixture.whenStable();
    choose(el, 'guardians[0].idType', 'PASSPORT');
    await fixture.whenStable();
    type(el, 'guardians[0].dateOfBirth', '2015-01-01');
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(errorOf(el, 'guardians[0].relationshipNote')).toBe(
      t('errors.patient.guardian-relationship-note-required'),
    );
    expect(errorOf(el, 'guardians[0].idCountry')).toBe(t('errors.validation.not-blank'));
    expect(errorOf(el, 'guardians[0].dateOfBirth')).toBe(t('errors.patient.guardian-not-adult'));
  });

  it('at least one guardian is required', async () => {
    const { fixture, el, t } = await render();
    click(el, 'remove-guardian');
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(testId(el, 'guardians-error')?.textContent?.trim()).toBe(
      t('errors.patient.guardian-required'),
    );
    click(el, 'add-guardian');
    await fixture.whenStable();
    expect(el.querySelectorAll('[data-testid="guardian"]').length).toBe(1);
  });
});
