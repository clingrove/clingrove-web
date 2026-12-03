import { TestBed } from '@angular/core/testing';
import { FormErrorsService } from '@clingrove/ui';

import { StepCenters } from './step-centers';
import { errorOf, renderStep, type } from './wizard-testing';

function fillCenter(el: HTMLElement, index: number, nameEn: string): void {
  const p = `centers[${index}]`;
  type(el, `${p}.nameAr`, 'مركز');
  type(el, `${p}.nameEn`, nameEn);
  type(el, `${p}.mohLicenseNo`, 'MOH-1');
  type(el, `${p}.mohLicenseExpiry`, '2099-01-01');
  type(el, `${p}.city`, 'القاهرة');
  type(el, `${p}.address`, 'شارع 1');
  type(el, `${p}.phone`, '01001234567');
}

describe('StepCenters', () => {
  it('starts with one center card and adds more', async () => {
    const { fixture, el } = await renderStep(StepCenters);
    expect(el.querySelectorAll('[data-testid="center-card"]').length).toBe(1);
    // The only center can't be removed: at least one is required.
    expect(el.querySelector('[data-testid="remove-center"]')).toBeNull();
    el.querySelector<HTMLButtonElement>('[data-testid="add-center"]')?.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('[data-testid="center-card"]').length).toBe(2);
    expect(el.querySelectorAll('[data-testid="remove-center"]').length).toBe(2);
  });

  it('offers only the specialties chosen in step 2', async () => {
    const { fixture, el, store } = await renderStep(StepCenters);
    expect(el.querySelectorAll('[data-testid="center-specialty"]').length).toBe(0);

    store.toggleCatalogSpecialty('DENTISTRY', true);
    await fixture.whenStable();
    const boxes = Array.from(
      el.querySelectorAll<HTMLInputElement>('[data-testid="center-specialty"]'),
    );
    expect(boxes.map((b) => b.value)).toEqual(['DENTISTRY']);
  });

  it('needs every center field and at least one specialty per center', async () => {
    const { fixture, el, store, t } = await renderStep(StepCenters);
    store.toggleCatalogSpecialty('DENTISTRY', true);
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(errorOf(el, 'centers[0].nameEn')).toBe(t('errors.validation.not-blank'));
    expect(errorOf(el, 'centers[0].mohLicenseExpiry')).toBe(t('errors.validation.not-blank'));
    expect(errorOf(el, 'centers[0].etaBranchCode')).toBeNull();
    expect(el.querySelector('[data-testid="center-specialties-error"]')?.textContent?.trim()).toBe(
      t('errors.center.specialty-required'),
    );

    fillCenter(el, 0, 'Nasr City');
    type(el, 'centers[0].mohLicenseExpiry', '2001-01-01');
    store.centers.at(0).controls.governorateCode.setValue('CAI');
    el.querySelector<HTMLInputElement>('[data-testid="center-specialty"]')?.click();
    await fixture.whenStable();
    expect(errorOf(el, 'centers[0].mohLicenseExpiry')).toBe(t('errors.validation.date-in-past'));
    expect(fixture.componentInstance.validate()).toBeFalse();

    type(el, 'centers[0].mohLicenseExpiry', '2099-01-01');
    await fixture.whenStable();
    expect(fixture.componentInstance.validate()).toBeTrue();
    expect(el.querySelector('[data-testid="center-specialties-error"]')).toBeNull();
  });

  it('refuses two centers with the same English name', async () => {
    const { fixture, el, store, t } = await renderStep(StepCenters);
    store.toggleCatalogSpecialty('DENTISTRY', true);
    store.addCenter();
    await fixture.whenStable();
    for (const i of [0, 1]) {
      fillCenter(el, i, i === 0 ? 'Nasr City' : ' nasr city');
      store.centers.at(i).controls.governorateCode.setValue('CAI');
      store.toggleCenterSpecialty(store.centers.at(i), 'DENTISTRY', true);
    }
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="step-error"]')?.textContent?.trim()).toBe(
      t('errors.center.duplicate-name'),
    );
  });

  it('drops a specialty from the centers when it is unchecked in step 2', async () => {
    const { store } = await renderStep(StepCenters);
    store.toggleCatalogSpecialty('DENTISTRY', true);
    store.toggleCatalogSpecialty('DERMATOLOGY', true);
    const center = store.centers.at(0);
    store.toggleCenterSpecialty(center, 'DENTISTRY', true);
    store.toggleCenterSpecialty(center, 'DERMATOLOGY', true);
    store.toggleCatalogSpecialty('DENTISTRY', false);
    expect(center.controls.specialties.value).toEqual(['DERMATOLOGY']);
  });

  it("shows the server's error for a center's specialties", async () => {
    const { fixture, el } = await renderStep(StepCenters);
    TestBed.inject(FormErrorsService).set([
      { field: 'centers[0].specialties', message: 'مطلوب تخصص' },
    ]);
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="center-specialties-error"]')?.textContent?.trim()).toBe(
      'مطلوب تخصص',
    );
  });
});
