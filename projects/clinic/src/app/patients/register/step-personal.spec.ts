import { type } from '../../admin/admin-testing';
import { ADULT_NID, choose, errorOf, setUpRegister, testId } from './register-testing';
import { StepPersonal } from './step-personal';

describe('StepPersonal', () => {
  it('needs both names, gender and date of birth', async () => {
    const { fixture, el, t } = await setUpRegister(StepPersonal);
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    for (const field of ['nameAr', 'nameEn', 'gender', 'dateOfBirth']) {
      expect(errorOf(el, field)).withContext(field).toBe(t('errors.validation.not-blank'));
    }
  });

  it('checks the Arabic and English names like the server', async () => {
    const { fixture, el, t, backend } = await setUpRegister(StepPersonal);
    type(el, 'nameAr', 'Mona');
    type(el, 'nameEn', 'منى');
    await fixture.whenStable();
    expect(errorOf(el, 'nameAr')).toBe(t('errors.patient.name-ar-invalid'));
    expect(errorOf(el, 'nameEn')).toBe(t('errors.patient.name-en-invalid'));
    type(el, 'nameAr', 'منى');
    await fixture.whenStable();
    expect(errorOf(el, 'nameAr')).toBe(t('errors.patient.name-ar-too-short'));
    backend.verify();
  });

  it('suggests the English name from the Arabic one; typing replaces it', async () => {
    const { fixture, el, backend, store } = await setUpRegister(StepPersonal);
    type(el, 'nameAr', 'منى  أحمد');
    el.querySelector('input[name="nameAr"]')!.dispatchEvent(
      new Event('focusout', { bubbles: true }),
    );
    const req = backend.expectOne('/api/v1/patients/transliterate');
    expect(req.request.body).toEqual({ nameAr: 'منى أحمد' });
    req.flush({ nameEn: 'Mona Ahmed' });
    await fixture.whenStable();
    expect(store().personal.controls.nameEn.value).toBe('Mona Ahmed');
    expect(testId(el, 'name-suggested')).not.toBeNull();

    type(el, 'nameEn', 'Muna Ahmad');
    await fixture.whenStable();
    expect(testId(el, 'name-suggested')).toBeNull();
    el.querySelector('input[name="nameAr"]')!.dispatchEvent(
      new Event('focusout', { bubbles: true }),
    );
    backend.expectNone('/api/v1/patients/transliterate');
  });

  it('locks gender and date of birth from a National ID', async () => {
    const { fixture, el, store } = await setUpRegister(StepPersonal);
    store().identity.patchValue({ nationalId: ADULT_NID });
    await fixture.whenStable();
    expect(store().personal.controls.gender.disabled).toBeTrue();
    expect(store().personal.getRawValue().dateOfBirth).toBe('1990-01-15');
    expect(el.querySelector<HTMLSelectElement>('select[name="gender"]')?.disabled).toBeTrue();
    expect(testId(el, 'locked-hint')).not.toBeNull();
  });

  it('a child without ID must be under 18', async () => {
    const { fixture, el, t, store } = await setUpRegister(StepPersonal);
    store().identity.patchValue({ choice: 'NO_ID_MINOR' });
    await fixture.whenStable();
    type(el, 'dateOfBirth', '1990-01-01');
    choose(el, 'gender', 'FEMALE');
    await fixture.whenStable();
    expect(errorOf(el, 'dateOfBirth')).toBe(t('errors.patient.identity-kind-mismatch'));
    type(el, 'dateOfBirth', '2099-01-01');
    await fixture.whenStable();
    expect(errorOf(el, 'dateOfBirth')).toBe(t('errors.patient.date-of-birth-invalid'));
  });
});
