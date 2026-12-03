import { StepOrgAdmin } from './step-org-admin';
import { NATIONAL_ID, errorOf, renderStep, type } from './wizard-testing';

describe('StepOrgAdmin', () => {
  it('needs names, email and an Egyptian mobile', async () => {
    const { fixture, el, t } = await renderStep(StepOrgAdmin);
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    for (const field of ['orgAdmin.fullNameAr', 'orgAdmin.fullNameEn', 'orgAdmin.email']) {
      expect(errorOf(el, field)).withContext(field).toBe(t('errors.validation.not-blank'));
    }
    type(el, 'orgAdmin.mobile', '0223456789');
    await fixture.whenStable();
    expect(errorOf(el, 'orgAdmin.mobile')).toBe(t('errors.validation.egyptian-mobile'));
  });

  it('doctor fields appear with "Is also a doctor" and are then required', async () => {
    const { fixture, el, store } = await renderStep(StepOrgAdmin);
    type(el, 'orgAdmin.fullNameAr', 'سارة');
    type(el, 'orgAdmin.fullNameEn', 'Sara');
    type(el, 'orgAdmin.email', 'sara@a.example');
    type(el, 'orgAdmin.mobile', '01112345678');
    expect(el.querySelector('[data-testid="doctor"]')).toBeNull();
    expect(fixture.componentInstance.validate()).toBeTrue();

    el.querySelector<HTMLInputElement>('[data-testid="is-doctor"]')?.click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="doctor"]')).not.toBeNull();
    expect(store.orgAdmin.controls.doctor.enabled).toBeTrue();
    expect(fixture.componentInstance.validate()).toBeFalse();

    el.querySelector<HTMLInputElement>('[data-testid="is-doctor"]')?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.validate()).toBeTrue();
  });

  it('checks the National ID and that gender and birth date match it', async () => {
    const { fixture, el, store, t } = await renderStep(StepOrgAdmin);
    store.orgAdmin.controls.isDoctor.setValue(true);
    await fixture.whenStable();

    type(el, 'orgAdmin.doctor.nationalId', '29013010123457'); // month 13
    await fixture.whenStable();
    expect(errorOf(el, 'orgAdmin.doctor.nationalId')).toBe(t('errors.doctor.national-id-invalid'));

    type(el, 'orgAdmin.doctor.nationalId', NATIONAL_ID);
    store.orgAdmin.controls.doctor.patchValue({ gender: 'FEMALE', dateOfBirth: '1990-01-01' });
    await fixture.whenStable();
    expect(errorOf(el, 'orgAdmin.doctor.nationalId')).toBe(t('errors.doctor.national-id-mismatch'));

    store.orgAdmin.controls.doctor.patchValue({ gender: 'MALE', dateOfBirth: '1990-01-02' });
    await fixture.whenStable();
    expect(errorOf(el, 'orgAdmin.doctor.nationalId')).toBe(t('errors.doctor.national-id-mismatch'));

    store.orgAdmin.controls.doctor.patchValue({ dateOfBirth: '1990-01-01' });
    await fixture.whenStable();
    expect(errorOf(el, 'orgAdmin.doctor.nationalId')).toBeNull();
  });

  it('checks syndicate number and card expiry like the server', async () => {
    const { fixture, el, store, t } = await renderStep(StepOrgAdmin);
    store.orgAdmin.controls.isDoctor.setValue(true);
    await fixture.whenStable();
    type(el, 'orgAdmin.doctor.syndicateNo', '123456789');
    type(el, 'orgAdmin.doctor.syndicateCardExpiry', '2001-01-01');
    await fixture.whenStable();
    expect(errorOf(el, 'orgAdmin.doctor.syndicateNo')).toBe(t('errors.validation.syndicate-no'));
    expect(errorOf(el, 'orgAdmin.doctor.syndicateCardExpiry')).toBe(
      t('errors.validation.date-in-past'),
    );
  });

  describe('center picker', () => {
    async function withTwoCenters() {
      const harness = await renderStep(StepOrgAdmin);
      const { store, fixture } = harness;
      store.toggleCatalogSpecialty('DENTISTRY', true);
      store.toggleCatalogSpecialty('DERMATOLOGY', true);
      const c1 = store.centers.at(0);
      c1.patchValue({ nameAr: 'مدينة نصر', nameEn: 'Nasr City' });
      store.toggleCenterSpecialty(c1, 'DENTISTRY', true);
      const c2 = store.addCenter();
      c2.patchValue({ nameAr: 'الدقي', nameEn: 'Dokki' });
      store.toggleCenterSpecialty(c2, 'DERMATOLOGY', true);
      store.orgAdmin.controls.isDoctor.setValue(true);
      await fixture.whenStable();
      return harness;
    }

    function listedCenters(el: HTMLElement): string[] {
      return Array.from(el.querySelectorAll<HTMLInputElement>('[data-testid="doctor-center"]')).map(
        (box) => box.value,
      );
    }

    it('lists nothing until a specialty is chosen', async () => {
      const { el } = await withTwoCenters();
      expect(listedCenters(el)).toEqual([]);
      expect(el.querySelector('[data-testid="centers-hint"]')).not.toBeNull();
    });

    it('offers only the specialties of step 2', async () => {
      const { el } = await withTwoCenters();
      const options = Array.from(
        el.querySelectorAll<HTMLOptionElement>('[data-testid="doctor-specialty"] option'),
      ).map((o) => o.value);
      expect(options).toEqual(['', 'DENTISTRY', 'DERMATOLOGY']);
    });

    it('shows only the centers offering the chosen specialty', async () => {
      const { el, store, fixture } = await withTwoCenters();
      const select = el.querySelector<HTMLSelectElement>(
        '[data-testid="doctor-specialty"] select',
      )!;
      select.value = 'DENTISTRY';
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(listedCenters(el)).toEqual(['c1']);
      expect(el.textContent).toContain('مدينة نصر');
      expect(el.textContent).not.toContain('الدقي');

      store.orgAdmin.controls.doctor.controls.specialty.setValue('DERMATOLOGY');
      await fixture.whenStable();
      expect(listedCenters(el)).toEqual(['c2']);
    });

    it('drops chosen centers that stop matching the specialty', async () => {
      const { el, store, fixture } = await withTwoCenters();
      const doctor = store.orgAdmin.controls.doctor.controls;
      doctor.specialty.setValue('DENTISTRY');
      await fixture.whenStable();
      el.querySelector<HTMLInputElement>('[data-testid="doctor-center"]')?.click();
      expect(doctor.centers.value).toEqual(['c1']);

      doctor.specialty.setValue('DERMATOLOGY');
      expect(doctor.centers.value).toEqual([]);

      // Same when the center stops offering the specialty in step 3.
      doctor.specialty.setValue('DENTISTRY');
      store.toggleDoctorCenter('c1', true);
      store.toggleCenterSpecialty(store.centers.at(0), 'DENTISTRY', false);
      expect(doctor.centers.value).toEqual([]);
      await fixture.whenStable();
      expect(listedCenters(el)).toEqual([]);
    });

    it('says when no center offers the specialty', async () => {
      const { el, store, fixture } = await withTwoCenters();
      store.toggleCenterSpecialty(store.centers.at(1), 'DERMATOLOGY', false);
      store.orgAdmin.controls.doctor.controls.specialty.setValue('DERMATOLOGY');
      await fixture.whenStable();
      expect(listedCenters(el)).toEqual([]);
      expect(el.querySelector('[data-testid="centers-hint"]')).not.toBeNull();
    });
  });
});
