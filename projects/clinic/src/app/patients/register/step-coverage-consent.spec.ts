import { click, type } from '../../admin/admin-testing';
import { PayerOption } from '../patients.models';
import { choose, errorOf, fillAdult, MINOR_NID, setUpRegister, testId } from './register-testing';
import { StepConsent } from './step-consent';
import { StepCoverage } from './step-coverage';
import { StepReview } from './step-review';

const PAYERS_URL = '/api/v1/patients/reference/payers';
const MISR = '3f2c1b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b';
const PAYERS: PayerOption[] = [
  { code: MISR, nameAr: 'مصر للتأمين', nameEn: 'Misr Insurance' },
  { code: '4a3d2c1b-6e5f-4a70-9b8c-1d0e2f3a4b5c', nameAr: 'أليانز', nameEn: 'Allianz' },
];

function options(el: HTMLElement, field: string): string[] {
  return Array.from(el.querySelectorAll(`select[name="${field}"] option`))
    .filter((o) => (o as HTMLOptionElement).value !== '')
    .map((o) => o.textContent!.trim());
}

function payerLabel(el: HTMLElement): string {
  return testId(el, 'payer')!.querySelector('label')!.textContent!.trim();
}

describe('StepCoverage', () => {
  async function render(payers: PayerOption[] = PAYERS) {
    const h = await setUpRegister(StepCoverage);
    const req = h.backend.expectOne(PAYERS_URL);
    expect(req.request.method).toBe('GET');
    req.flush(payers);
    await h.fixture.whenStable();
    return h;
  }

  it('no coverage is self-pay and valid', async () => {
    const { fixture, el } = await render();
    expect(testId(el, 'self-pay')).not.toBeNull();
    expect(fixture.componentInstance.validate()).toBeTrue();
  });

  it('has no referral note', async () => {
    const { el, store } = await render();
    expect(el.querySelector('[name="referralNote"]')).toBeNull();
    expect('referralNote' in store().coverage.controls).toBeFalse();
    expect('referralNote' in store().toRequest()).toBeFalse();
  });

  it('the insurance company is chosen by name (ar / en) and its ID is sent', async () => {
    const { fixture, el, store, useLanguage } = await render();
    click(el, 'add-coverage');
    await fixture.whenStable();
    expect(payerLabel(el)).toBe('اسم شركة التأمين');
    expect(options(el, 'coverages[0].payerId')).toEqual(['مصر للتأمين', 'أليانز']);

    await useLanguage('en');
    expect(payerLabel(el)).toBe('Insurance company name');
    expect(options(el, 'coverages[0].payerId')).toEqual(['Misr Insurance', 'Allianz']);

    expect(fixture.componentInstance.validate()).toBeFalse();
    await fixture.whenStable();
    expect(errorOf(el, 'coverages[0].payerId')).toBeTruthy();

    choose(el, 'coverages[0].payerId', MISR);
    type(el, 'coverages[0].memberNo', 'M-1');
    expect(fixture.componentInstance.validate()).toBeTrue();
    expect(store().toRequest().coverages).toEqual([
      { payerId: MISR, memberNo: 'M-1', primary: true },
    ]);
  });

  it('says so when the org has no active payers, instead of an empty select (ar / en)', async () => {
    const { el, useLanguage } = await render([]);
    expect(testId(el, 'no-payers')?.textContent?.trim()).toBe('لا توجد شركات تأمين نشطة.');
    expect(testId(el, 'add-coverage')).toBeNull();
    expect(el.querySelector('select')).toBeNull();
    await useLanguage('en');
    expect(testId(el, 'no-payers')?.textContent?.trim()).toBe('No active insurance companies.');
  });
});

describe('StepReview coverage', () => {
  it('shows the insurance company name, never its ID (ar / en)', async () => {
    const { fixture, el, store, useLanguage } = await setUpRegister(StepReview);
    fillAdult(store());
    store().payers.set(PAYERS);
    store().addCoverage();
    store().coverage.controls.coverages.at(0).patchValue({ payerId: MISR, memberNo: 'M-1' });
    await fixture.whenStable();
    const coverage = () => testId(el, 'review-coverage')!.textContent!;
    expect(coverage()).toContain('مصر للتأمين · M-1');
    expect(coverage()).not.toContain(MISR);
    await useLanguage('en');
    expect(coverage()).toContain('Misr Insurance · M-1');
    expect(coverage()).not.toContain(MISR);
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
