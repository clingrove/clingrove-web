import { TestBed } from '@angular/core/testing';

import { type } from '../../admin/admin-testing';
import { SCAN_POLLING, SCAN_SESSIONS_API } from '../../scan/scan-api';
import {
  PAIRING_TOKEN,
  PAIRING_URL,
  SESSION_ID,
  lowField,
  nextRequest,
  scanFields,
  waitFor,
} from '../../scan/scan-testing';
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

  describe('Scan ID (LLD-PAT-01 §4.3)', () => {
    const fast = { provide: SCAN_POLLING, useValue: { intervalMs: 5, maxMs: 400 } };

    async function openScan() {
      const h = await setUpRegister(StepIdentity, { providers: [fast] });
      testId(h.el, 'scan-id')!.click();
      await h.fixture.whenStable();
      h.backend.expectOne({ method: 'POST', url: SCAN_SESSIONS_API }).flush({
        id: SESSION_ID,
        status: 'WAITING',
        expiresAt: '2026-12-12T10:05:00Z',
        pairingUrl: PAIRING_URL,
      });
      await h.fixture.whenStable();
      return h;
    }

    async function poll(h: Awaited<ReturnType<typeof openScan>>, body: object) {
      (await nextRequest(h.backend, 'GET', `${SCAN_SESSIONS_API}/${SESSION_ID}`)).flush({
        id: SESSION_ID,
        expiresAt: '2026-12-12T10:05:00Z',
        resultExpiresAt: null,
        fields: null,
        ...body,
      });
      await h.fixture.whenStable();
    }

    it('shows the pairing QR, never the pairing URL', async () => {
      const h = await openScan();
      const qr = testId(h.el, 'scan-qr') as HTMLImageElement;
      expect(qr.src).toMatch(/^data:image\//);
      expect(h.el.textContent).not.toContain(PAIRING_TOKEN);
      expect((testId(h.el, 'scan-id') as HTMLButtonElement).disabled).toBeTrue();
      testId(h.el, 'scan-cancel')!.click();
      await h.fixture.whenStable();
      expect(testId(h.el, 'scan-pairing')).toBeNull();
    });

    it('polls until the card is read, fills the form and highlights low confidence', async () => {
      const h = await openScan();
      await poll(h, { status: 'WAITING' });
      await poll(h, { status: 'PROCESSING' });
      expect(testId(h.el, 'scan-processing')).not.toBeNull();
      await poll(h, {
        status: 'COMPLETED',
        fields: scanFields({ nationalId: lowField(ADULT_NID, 0.7) }),
      });
      expect(testId(h.el, 'scan-pairing')).toBeNull();
      expect(h.store().identity.controls.nationalId.value).toBe(ADULT_NID);
      expect(h.store().personal.controls.nameAr.value).toBe('محمد أحمد علي');
      const number = h.el.querySelector('[name="identity.number"]')!.closest('clg-input')!;
      expect(number.hasAttribute('data-scan-low')).toBeTrue();
      expect(
        h.el
          .querySelector('[name="identity.cardExpiry"]')!
          .closest('clg-input')!
          .hasAttribute('data-scan-low'),
      ).toBeFalse();
      expect(testId(h.el, 'scan-low')?.textContent).toContain(
        h.t('patients.register.scan.fields.nationalId'),
      );
      h.backend.verify();
    });

    it('a card that could not be read asks for a new QR', async () => {
      const h = await openScan();
      await poll(h, { status: 'FAILED' });
      expect(testId(h.el, 'scan-problem')?.textContent?.trim()).toBe(
        h.t('patients.register.scan.failed'),
      );
      testId(h.el, 'scan-retry')!.click();
      await h.fixture.whenStable();
      h.backend.expectOne({ method: 'POST', url: SCAN_SESSIONS_API });
    });

    it('a card that could not be read (UNREADABLE) asks for a new QR', async () => {
      const h = await openScan();
      await poll(h, { status: 'FAILED', failureReason: 'UNREADABLE' });
      expect(testId(h.el, 'scan-problem')?.textContent?.trim()).toBe(
        h.t('patients.register.scan.failed'),
      );
      expect(testId(h.el, 'scan-retry')).not.toBeNull();
    });

    it('no card in the photos (CARD_NOT_FOUND) asks for a new QR, focused', async () => {
      const h = await openScan();
      await poll(h, { status: 'FAILED', failureReason: 'CARD_NOT_FOUND' });
      const text = testId(h.el, 'scan-problem')?.textContent?.trim();
      expect(text).toBe(h.t('patients.register.scan.cardNotFound'));
      expect(text).not.toBe('patients.register.scan.cardNotFound');
      const retry = testId(h.el, 'scan-retry');
      await waitFor(() => document.activeElement === retry);
      expect(document.activeElement).toBe(retry);
      expect(testId(h.el, 'scan-qr')).toBeNull();
    });

    it('scanning unavailable asks to type the details, without a new QR', async () => {
      const h = await openScan();
      await poll(h, { status: 'FAILED', failureReason: 'UNAVAILABLE' });
      const text = testId(h.el, 'scan-problem')?.textContent?.trim();
      expect(text).toBe(h.t('patients.register.scan.unavailable'));
      expect(text).not.toBe('patients.register.scan.unavailable');
      expect(testId(h.el, 'scan-retry')).toBeNull();
      expect(testId(h.el, 'scan-cancel')).not.toBeNull();
    });

    it('stops polling after the pairing time', async () => {
      const h = await openScan();
      await waitFor(() => {
        h.backend
          .match({ method: 'GET', url: `${SCAN_SESSIONS_API}/${SESSION_ID}` })
          .filter((r) => !r.cancelled)
          .forEach((r) => r.flush({ id: SESSION_ID, status: 'WAITING', fields: null }));
        h.fixture.detectChanges();
        return testId(h.el, 'scan-problem') !== null;
      });
      expect(testId(h.el, 'scan-problem')?.textContent?.trim()).toBe(
        h.t('patients.register.scan.expired'),
      );
    });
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
