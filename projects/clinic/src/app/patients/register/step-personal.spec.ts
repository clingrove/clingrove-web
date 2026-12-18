import { type } from '../../admin/admin-testing';
import { scanFields } from '../../scan/scan-testing';
import { ADULT_NID, MINOR_NID, choose, errorOf, setUpRegister, testId } from './register-testing';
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

  for (const lang of ['ar', 'en'] as const) {
    it(`hides and clears marital status and occupation for a child (${lang})`, async () => {
      const { fixture, el, store, useLanguage } = await setUpRegister(StepPersonal);
      await useLanguage(lang);
      expect(document.documentElement.dir).toBe(lang === 'ar' ? 'rtl' : 'ltr');
      const shown = () => ({
        marital: !!el.querySelector('select[name="maritalStatus"]'),
        occupation: !!el.querySelector('input[name="occupation"]'),
      });

      // Adult by National ID: both shown.
      store().identity.patchValue({ nationalId: ADULT_NID });
      await fixture.whenStable();
      expect(shown()).toEqual({ marital: true, occupation: true });
      choose(el, 'maritalStatus', 'MARRIED');
      type(el, 'occupation', 'مهندس');
      expect(store().toRequest().occupation).toBe('مهندس');

      // Child by National ID: hidden and cleared, not sent.
      store().identity.patchValue({ nationalId: MINOR_NID });
      await fixture.whenStable();
      expect(shown()).toEqual({ marital: false, occupation: false });
      expect(store().personal.getRawValue()).toEqual(
        jasmine.objectContaining({ maritalStatus: '', occupation: '' }),
      );
      const body = store().toRequest();
      expect(body.maritalStatus).toBeUndefined();
      expect(body.occupation).toBeUndefined();

      // Back to an adult: shown again, empty.
      store().identity.patchValue({ nationalId: ADULT_NID });
      await fixture.whenStable();
      expect(shown()).toEqual({ marital: true, occupation: true });
      expect(el.querySelector<HTMLInputElement>('input[name="occupation"]')!.value).toBe('');
    });
  }

  it('hides them for a typed date of birth under 18 and for a child without ID', async () => {
    const { fixture, el, store } = await setUpRegister(StepPersonal);
    store().identity.patchValue({ choice: 'PASSPORT' });
    await fixture.whenStable();
    type(el, 'occupation', 'طالب');
    type(el, 'dateOfBirth', '2012-03-01');
    await fixture.whenStable();
    expect(el.querySelector('input[name="occupation"]')).toBeNull();
    expect(store().personal.controls.occupation.value).toBe('');
    type(el, 'dateOfBirth', '1990-03-01');
    await fixture.whenStable();
    expect(el.querySelector('input[name="occupation"]')).not.toBeNull();

    store().identity.patchValue({ choice: 'NO_ID_MINOR' });
    await fixture.whenStable();
    expect(el.querySelector('select[name="maritalStatus"]')).toBeNull();
  });

  it('a scanned child card with an occupation leaves both fields empty and hidden', async () => {
    const { fixture, el, store } = await setUpRegister(StepPersonal);
    store().applyScan(scanFields({ nationalId: { value: MINOR_NID, confidence: 0.99 } }));
    await fixture.whenStable();
    expect(store().isMinor()).toBeTrue();
    expect(store().personal.getRawValue()).toEqual(
      jasmine.objectContaining({ nameAr: 'محمد أحمد علي', maritalStatus: '', occupation: '' }),
    );
    expect(store().lowConfidence().size).toBe(0);
    expect(el.querySelector('input[name="occupation"]')).toBeNull();
    expect(el.querySelector('select[name="maritalStatus"]')).toBeNull();
    expect(store().toRequest().occupation).toBeUndefined();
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
