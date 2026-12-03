import { TestBed } from '@angular/core/testing';
import { FormErrorsService } from '@clingrove/ui';

import { StepSpecialties } from './step-specialties';
import { renderStep } from './wizard-testing';

describe('StepSpecialties', () => {
  it('lists the catalog and needs at least one specialty', async () => {
    const { fixture, el, t } = await renderStep(StepSpecialties);
    expect(el.querySelectorAll('[data-testid="catalog-specialty"]').length).toBe(2);
    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="step-error"]')?.textContent?.trim()).toBe(
      t('errors.specialty.required'),
    );

    el.querySelector<HTMLInputElement>('[data-testid="catalog-specialty"]')?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.validate()).toBeTrue();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="step-error"]')).toBeNull();
  });

  it('adds a custom specialty with both names; a custom one is enough', async () => {
    const { fixture, el, store, t } = await renderStep(StepSpecialties);
    el.querySelector<HTMLButtonElement>('[data-testid="add-custom"]')?.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('[data-testid="input-error"]').length).toBe(2);
    expect(el.querySelector('[data-testid="input-error"]')?.textContent?.trim()).toBe(
      t('errors.validation.not-blank'),
    );

    const [ar, en] = Array.from(el.querySelectorAll<HTMLInputElement>('clg-bilingual-field input'));
    ar.value = 'زراعة الأسنان';
    ar.dispatchEvent(new Event('input'));
    en.value = 'Implantology';
    en.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('[data-testid="add-custom"]')?.click();
    await fixture.whenStable();

    expect(el.querySelectorAll('[data-testid="custom-specialty"]').length).toBe(1);
    expect(store.chosenSpecialties().map((s) => s.ref)).toEqual(['Implantology']);
    expect(fixture.componentInstance.validate()).toBeTrue();
  });

  it('refuses a custom name that is already a specialty (unique English name)', async () => {
    const { fixture, el, store, t } = await renderStep(StepSpecialties);
    const [ar, en] = Array.from(el.querySelectorAll<HTMLInputElement>('clg-bilingual-field input'));
    ar.value = 'أسنان';
    ar.dispatchEvent(new Event('input'));
    en.value = ' dentistry ';
    en.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('[data-testid="add-custom"]')?.click();
    await fixture.whenStable();
    expect(store.specialties.controls.custom.value.length).toBe(0);
    expect(el.querySelector('[data-testid="input-error"]')?.textContent?.trim()).toBe(
      t('errors.specialty.duplicate'),
    );
  });

  it('shows server errors for specialties', async () => {
    const { fixture, el } = await renderStep(StepSpecialties);
    TestBed.inject(FormErrorsService).set([{ field: 'specialties[1]', message: 'مكرر' }]);
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="server-error"]')?.textContent?.trim()).toBe('مكرر');
  });
});
