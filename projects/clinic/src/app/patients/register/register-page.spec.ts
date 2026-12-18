import { TestBed } from '@angular/core/testing';
import { ClgDialogService, ToastService } from '@clingrove/ui';
import { of } from 'rxjs';

import { click, problem, type } from '../../admin/admin-testing';
import { CENTER_A } from '../patients-testing';
import { RegisterHandoff } from './register-handoff';
import { RegisterPage } from './register-page';
import { RegisterStore } from './register.store';
import { maskId } from './step-review';
import {
  ADULT_NID,
  GUARDIAN_NID,
  choose,
  errorOf,
  fillAdult,
  fillChildWithoutId,
  setUpRegisterPage,
  testId,
} from './register-testing';

const URL = '/api/v1/patients';
type Harness = Awaited<ReturnType<typeof setUpRegisterPage<RegisterPage>>>;

function headers(h: Harness): string[] {
  return [...h.el.querySelectorAll('[data-testid="step-header"]')].map(
    (e) => e.textContent?.replace(/\s+/g, ' ').trim() ?? '',
  );
}

function selectedHeader(h: Harness): string {
  return (
    h.el.querySelector('[data-testid="step-header"][aria-selected="true"]')?.textContent ?? ''
  ).trim();
}

/** Filled and on Review, ready to Register. */
async function onReview(h: Harness, fill: (s: ReturnType<Harness['store']>) => void = fillAdult) {
  fill(h.store());
  await h.stable();
  h.page().goTo('review');
  await h.stable();
}

describe('RegisterPage', () => {
  for (const lang of ['ar', 'en'] as const) {
    it(`registers a walk-in step by step (happy path, ${lang})`, async () => {
      const h = await setUpRegisterPage(RegisterPage, '/patients/register');
      await h.useLanguage(lang);
      const toasts = TestBed.inject(ToastService);
      spyOn(toasts, 'show').and.callThrough();
      expect(document.documentElement.dir).toBe(lang === 'ar' ? 'rtl' : 'ltr');
      expect(headers(h).map((x) => x.replace(/^\d+ /, ''))).toEqual(
        ['identity', 'personal', 'contact', 'coverage', 'consent', 'review'].map((s) =>
          h.t(`patients.register.steps.${s}`),
        ),
      );

      // Identity: one center, so no center select.
      type(h.el, 'identity.number', ADULT_NID);
      click(h.el, 'next');
      await h.stable();
      // Personal: gender and DOB come from the ID.
      expect(selectedHeader(h)).toContain(h.t('patients.register.steps.personal'));
      type(h.el, 'nameAr', 'محمد أحمد علي');
      type(h.el, 'nameEn', 'Mohamed Ahmed Ali');
      click(h.el, 'next');
      await h.stable();
      // Contact.
      type(h.el, 'mobile', '01001234567');
      choose(h.el, 'address.governorateCode', 'CAI');
      click(h.el, 'add-contact');
      await h.stable();
      type(h.el, 'emergencyContacts[0].name', 'أحمد علي');
      type(h.el, 'emergencyContacts[0].relationship', 'أخ');
      type(h.el, 'emergencyContacts[0].mobile', '01112345678');
      click(h.el, 'next');
      await h.stable();
      // Coverage: self-pay.
      click(h.el, 'next');
      await h.stable();
      // Consent: Next refuses until it is given.
      click(h.el, 'next');
      await h.stable();
      expect(testId(h.el, 'consent-error')).not.toBeNull();
      click(h.el, 'consent-data');
      click(h.el, 'next');
      await h.stable();
      // Review → Register.
      expect(testId(h.el, 'review')).not.toBeNull();
      expect(testId(h.el, 'review-identity')?.textContent).not.toContain(ADULT_NID);
      // The words follow the language (translated in the template, not built once in code).
      await h.useLanguage('en');
      expect(testId(h.el, 'review-personal')?.textContent).toContain('Male');
      expect(testId(h.el, 'review')?.textContent).not.toContain('patients.register.');
      click(h.el, 'register');
      const req = h.backend.expectOne(URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(
        jasmine.objectContaining({
          centerId: CENTER_A,
          identity: { kind: 'NATIONAL_ID', number: ADULT_NID },
          nameAr: 'محمد أحمد علي',
          mobile: '01001234567',
          registeredVia: 'DESK_FORM',
          guardians: [],
        }),
      );
      expect(req.request.body.provisionalPatientId).toBeUndefined();
      req.flush(
        {
          patientId: 'p9',
          mrn: '0000124-8',
          status: 'REGISTERED',
          fromProvisional: false,
          linkedProvisionalPatientId: null,
        },
        { status: 201, statusText: 'Created' },
      );
      await h.stable();
      expect(toasts.show).toHaveBeenCalledWith(
        jasmine.objectContaining({
          kind: 'success',
          text: h.t('patients.register.registered', { mrn: '0000124-8' }),
        }),
      );
      expect(h.router.url).toBe('/patients');
      expect(TestBed.inject(RegisterHandoff).takeSearch()).toEqual({ mrn: '0000124-8' });
    });
  }

  it('keeps the draft in memory only', async () => {
    const h = await setUpRegisterPage(RegisterPage, '/patients/register');
    const setItem = spyOn(Storage.prototype, 'setItem').and.callThrough();
    fillAdult(h.store());
    await h.stable();
    expect(setItem).not.toHaveBeenCalled();
    expect(h.router.url).toBe('/patients/register');
  });

  it('completes a Provisional: name, mobile and center prefilled; same record', async () => {
    const h = await setUpRegisterPage(RegisterPage, '/patients/p2/register', {
      before: () =>
        TestBed.inject(RegisterHandoff).givePrefill({
          id: 'p2',
          nameAr: 'كريم حسن',
          nameEn: 'Karim Hassan',
          mobile: '+201001234567',
          centerId: CENTER_A,
        }),
    });
    expect(h.el.textContent).toContain(h.t('patients.register.completeTitle'));
    expect(h.store().personal.controls.nameAr.value).toBe('كريم حسن');
    expect(h.store().contact.controls.mobile.value).toBe('01001234567');
    expect(testId(h.el, 'prefill-missing')).toBeNull();
    fillAdult(h.store());
    h.page().register();
    const req = h.backend.expectOne(URL);
    expect(req.request.body.provisionalPatientId).toBe('p2');
  });

  it('says when a Provisional was opened without its prefill (e.g. after a reload)', async () => {
    const h = await setUpRegisterPage(RegisterPage, '/patients/p2/register');
    expect(testId(h.el, 'prefill-missing')).not.toBeNull();
    expect(h.store().provisionalId()).toBe('p2');
  });

  it('Register goes back to the first invalid step', async () => {
    const h = await setUpRegisterPage(RegisterPage, '/patients/register');
    h.store().identity.patchValue({ nationalId: ADULT_NID });
    h.page().register();
    await h.stable();
    h.backend.expectNone(URL);
    expect(selectedHeader(h)).toContain(h.t('patients.register.steps.personal'));
  });

  describe('409 patient.duplicate', () => {
    const existing = {
      existingPatientId: 'p1',
      existingStatus: 'REGISTERED',
      existingMrn: '0000123-0',
    };

    it('shows the existing patient; Open goes to it in the search', async () => {
      const h = await setUpRegisterPage(RegisterPage, '/patients/register');
      await onReview(h);
      click(h.el, 'register');
      const { body, opts } = problem(409, 'patient.duplicate', existing);
      h.backend.expectOne(URL).flush(body, opts);
      await h.stable();
      const card = testId(h.el, 'duplicate-card')!;
      expect(card.textContent).toContain(h.t('patients.register.duplicate.title'));
      expect(testId(h.el, 'existing-patient')?.textContent).toContain('0000123-0');
      // Register is gone: the card's title takes the focus (and is scrolled into view).
      expect(document.activeElement).toBe(testId(h.el, 'duplicate-title'));
      expect(testId(h.el, 'link-existing')).toBeNull();
      expect(testId(h.el, 'reactivate')).toBeNull();
      expect(testId(h.el, 'register')).toBeNull();

      click(h.el, 'open-existing');
      await h.stable();
      expect(h.router.url).toBe('/patients');
      expect(TestBed.inject(RegisterHandoff).takeSearch()).toEqual({ mrn: '0000123-0' });
    });

    it('from a Provisional, moves the booking to the existing patient (linkToExisting)', async () => {
      const h = await setUpRegisterPage(RegisterPage, '/patients/p2/register');
      const toasts = TestBed.inject(ToastService);
      spyOn(toasts, 'success').and.callThrough();
      await onReview(h);
      click(h.el, 'register');
      const { body, opts } = problem(409, 'patient.duplicate', existing);
      h.backend.expectOne(URL).flush(body, opts);
      await h.stable();

      click(h.el, 'link-existing');
      const req = h.backend.expectOne(URL);
      expect(req.request.body).toEqual(
        jasmine.objectContaining({ provisionalPatientId: 'p2', linkToExisting: 'p1' }),
      );
      req.flush(
        {
          patientId: 'p1',
          mrn: '0000123-0',
          status: 'REGISTERED',
          fromProvisional: false,
          linkedProvisionalPatientId: 'p2',
        },
        { status: 200, statusText: 'OK' },
      );
      await h.stable();
      expect(toasts.success).toHaveBeenCalledWith('patients.register.linked');
      expect(h.router.url).toBe('/patients');
    });

    it('an Inactive patient can be reactivated with a note', async () => {
      const h = await setUpRegisterPage(RegisterPage, '/patients/register');
      spyOn(TestBed.inject(ClgDialogService), 'open').and.returnValue({
        closed: of('عاد للمتابعة'),
      } as never);
      await onReview(h);
      click(h.el, 'register');
      const { body, opts } = problem(409, 'patient.duplicate', {
        ...existing,
        existingStatus: 'INACTIVE',
      });
      h.backend.expectOne(URL).flush(body, opts);
      await h.stable();

      click(h.el, 'reactivate');
      const req = h.backend.expectOne('/api/v1/patients/p1/reactivate');
      expect(req.request.body).toEqual({ note: 'عاد للمتابعة' });
      req.flush({});
      await h.stable();
      expect(h.router.url).toBe('/patients');
    });
  });

  describe('409 patient.possible-same-child', () => {
    const child = {
      patientId: 'c1',
      status: 'REGISTERED',
      mrn: '0000200-3',
      fullNameAr: 'محمد أحمد محمد',
      fullNameEn: 'Mohamed Ahmed Mohamed',
      gender: 'MALE',
      dateOfBirth: '2020-05-01',
      guardians: [
        {
          guardianId: 'g1',
          relationship: 'MOTHER',
          relationshipNote: null,
          fullNameAr: 'سارة علي',
          fullNameEn: 'Sara Ali',
          mobile: '+201099999999',
          idMasked: '28*****',
          primary: true,
          active: true,
        },
      ],
    };

    async function sameChildCard() {
      const h = await setUpRegisterPage(RegisterPage, '/patients/register');
      await onReview(h, fillChildWithoutId);
      click(h.el, 'register');
      const { body, opts } = problem(409, 'patient.possible-same-child', {
        existingChildren: [child],
      });
      h.backend.expectOne(URL).flush(body, opts);
      await h.stable();
      return h;
    }

    it('lists the existing child and guardians', async () => {
      const h = await sameChildCard();
      expect(testId(h.el, 'existing-child')?.textContent).toContain('محمد أحمد محمد');
      expect(testId(h.el, 'child-guardians')?.textContent).toContain('سارة علي');
      expect(testId(h.el, 'child-guardians')?.textContent).toContain(
        h.t('patients.register.relationship.MOTHER'),
      );
    });

    it('different child: asks a reason and registers with differentChild', async () => {
      const h = await sameChildCard();
      const open = spyOn(TestBed.inject(ClgDialogService), 'open').and.returnValue({
        closed: of('توأم'),
      } as never);
      click(h.el, 'different-child');
      expect(open).toHaveBeenCalled();
      const req = h.backend.expectOne(URL);
      expect(req.request.body.differentChild).toEqual({ reason: 'توأم' });
      expect(req.request.body.identity).toEqual({ kind: 'NO_ID_MINOR' });
    });

    it('a cancelled reason dialog sends nothing', async () => {
      const h = await sameChildCard();
      spyOn(TestBed.inject(ClgDialogService), 'open').and.returnValue({
        closed: of(undefined),
      } as never);
      click(h.el, 'different-child');
      h.backend.expectNone(URL);
    });

    it('same child: adds the new guardian to the existing child', async () => {
      const h = await sameChildCard();
      click(h.el, 'same-child');
      const req = h.backend.expectOne('/api/v1/patients/c1/guardians');
      expect(req.request.body).toEqual(
        jasmine.objectContaining({
          idNumber: GUARDIAN_NID,
          relationship: 'FATHER',
          primary: false,
        }),
      );
      req.flush({});
      await h.stable();
      expect(h.router.url).toBe('/patients');
      expect(TestBed.inject(RegisterHandoff).takeSearch()).toEqual({ mrn: '0000200-3' });
    });
  });

  describe('center errors (422)', () => {
    for (const code of ['patient.center-unknown', 'patient.center-inactive']) {
      it(`${code} is a clear message in Arabic and English`, async () => {
        const h = await setUpRegisterPage(RegisterPage, '/patients/register');
        await onReview(h);
        click(h.el, 'register');
        const { body, opts } = problem(422, code);
        h.backend.expectOne(URL).flush(body, opts);
        await h.stable();
        expect(testId(h.el, 'center-error')?.textContent?.trim()).toBe(h.t(`errors.${code}`));
        await h.useLanguage('en');
        expect(testId(h.el, 'center-error')?.textContent?.trim()).toBe(h.t(`errors.${code}`));
        expect(testId(h.el, 'register')).not.toBeNull(); // try again later
      });
    }

    it('center-unknown says to try again in a minute', async () => {
      const h = await setUpRegisterPage(RegisterPage, '/patients/register');
      await h.useLanguage('en');
      expect(h.t('errors.patient.center-unknown')).toBe(
        'This center is not available yet — try again in a minute.',
      );
    });
  });

  it('400 field errors go back to their step and field', async () => {
    const h = await setUpRegisterPage(RegisterPage, '/patients/register');
    await onReview(h);
    click(h.el, 'register');
    const { body, opts } = problem(400, 'common.validation-failed', {
      errors: [{ field: 'address.governorateCode', code: 'patient.governorate-invalid' }],
    });
    h.backend.expectOne(URL).flush(body, opts);
    await h.stable();
    expect(selectedHeader(h)).toContain(h.t('patients.register.steps.contact'));
    expect(errorOf(h.el, 'address.governorateCode')).toBeTruthy();
  });
  describe('guardians of a minor', () => {
    /** The fields of the API's GuardianInput (patient-service); any other name is a 400. */
    const API_GUARDIAN_FIELDS = [
      'relationship',
      'relationshipNote',
      'nameAr',
      'nameEn',
      'mobile',
      'idType',
      'idNumber',
      'idCountry',
      'dateOfBirth',
      'primary',
    ];

    /** A child without ID with two guardians: the father (National ID), the mother (passport). */
    function fillChildWithTwoGuardians(store: RegisterStore): void {
      fillChildWithoutId(store);
      store.contact.patchValue({ city: 'الدقي', address: '12 شارع التحرير' });
      store.addGuardian();
      store.guardians.at(1).patchValue({
        relationship: 'MOTHER',
        nameAr: 'سارة علي',
        nameEn: 'Sara Ali',
        mobile: '01112345678',
        idType: 'PASSPORT',
        idNumber: 'a1234567',
        idCountry: 'jo',
        dateOfBirth: '1988-04-03',
      });
    }

    const SENT_GUARDIANS = [
      {
        relationship: 'FATHER',
        nameAr: 'أحمد محمد',
        mobile: '01012345678',
        idType: 'NATIONAL_ID',
        idNumber: GUARDIAN_NID,
        primary: true,
      },
      {
        relationship: 'MOTHER',
        nameAr: 'سارة علي',
        nameEn: 'Sara Ali',
        mobile: '01112345678',
        idType: 'PASSPORT',
        idNumber: 'A1234567',
        idCountry: 'JO',
        dateOfBirth: '1988-04-03',
        primary: false,
      },
    ];

    function expectGuardians(body: { guardians: Record<string, unknown>[] }): void {
      expect(body.guardians).toEqual(SENT_GUARDIANS as never);
      for (const guardian of body.guardians) {
        expect(Object.keys(guardian).filter((k) => !API_GUARDIAN_FIELDS.includes(k))).toEqual([]);
      }
    }

    it('walk-in: POST /api/v1/patients sends guardians[] with the API field names', async () => {
      const h = await setUpRegisterPage(RegisterPage, '/patients/register');
      await onReview(h, fillChildWithTwoGuardians);
      click(h.el, 'register');
      const req = h.backend.expectOne(URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body.identity).toEqual({ kind: 'NO_ID_MINOR' });
      expect(req.request.body.address).toEqual({
        governorateCode: 'GIZ',
        city: 'الدقي',
        address: '12 شارع التحرير',
      });
      expect(req.request.body.provisionalPatientId).toBeUndefined();
      expectGuardians(req.request.body);
    });

    it('Provisional upgrade: the same guardians[] go with provisionalPatientId', async () => {
      const h = await setUpRegisterPage(RegisterPage, '/patients/p2/register', {
        before: () =>
          TestBed.inject(RegisterHandoff).givePrefill({
            id: 'p2',
            nameAr: 'كريم حسن',
            nameEn: 'Karim Hassan',
            mobile: '+201001234567',
            centerId: CENTER_A,
          }),
      });
      await onReview(h, fillChildWithTwoGuardians);
      click(h.el, 'register');
      const req = h.backend.expectOne(URL);
      expect(req.request.body.provisionalPatientId).toBe('p2');
      expectGuardians(req.request.body);
    });

    for (const lang of ['ar', 'en'] as const) {
      it(`review lists no empty or hidden field (${lang})`, async () => {
        const h = await setUpRegisterPage(RegisterPage, '/patients/register');
        await h.useLanguage(lang);
        await onReview(h, (s) => {
          fillAdult(s);
          s.contact.controls.emergencyContacts.clear();
          s.personal.patchValue({ occupation: 'مهندس', maritalStatus: 'MARRIED' });
        });
        const keys = () =>
          [...h.el.querySelectorAll('[data-testid="review-row"] dt')].map((e) =>
            e.textContent!.trim(),
          );
        expect(keys()).not.toContain(h.t('patients.register.contact.emergency'));
        expect(keys()).not.toContain(h.t('patients.register.contact.city'));
        expect(keys()).not.toContain(h.t('patients.register.contact.address'));
        expect(keys()).toContain(h.t('patients.register.review.occupation'));
        expect(testId(h.el, 'review-personal')!.textContent).toContain(
          h.t('patients.register.marital.MARRIED'),
        );
        expect(testId(h.el, 'review')!.textContent).not.toContain('—');

        // A child: marital status and occupation are hidden, so not listed.
        h.store().identity.patchValue({ choice: 'NO_ID_MINOR' });
        h.store().personal.patchValue({ gender: 'MALE', dateOfBirth: '2020-05-01' });
        await h.stable();
        expect(keys()).not.toContain(h.t('patients.register.review.occupation'));
        expect(keys()).not.toContain(h.t('patients.register.review.maritalStatus'));
        expect(keys()).not.toContain(h.t('patients.register.review.number'));
      });

      it(`review shows the address and each guardian, IDs masked (${lang})`, async () => {
        const h = await setUpRegisterPage(RegisterPage, '/patients/register');
        await h.useLanguage(lang);
        await onReview(h, fillChildWithTwoGuardians);
        const address = testId(h.el, 'review-address')!.textContent!;
        expect(address).toContain(h.t('patients.register.review.address'));
        expect(address).toContain(lang === 'ar' ? 'الجيزة' : 'Giza');
        expect(address).toContain('الدقي');
        expect(address).toContain('12 شارع التحرير');

        const cards = [...h.el.querySelectorAll<HTMLElement>('[data-testid="review-guardian"]')];
        expect(cards.length).toBe(2);
        const [father, mother] = cards.map((c) => c.textContent!.replace(/\s+/g, ' '));
        expect(father).toContain(h.t('patients.register.guardians.guardian', { n: 1 }));
        expect(father).toContain('أحمد محمد');
        expect(father).toContain(h.t('patients.register.relationship.FATHER'));
        expect(father).toContain('01012345678');
        expect(father).toContain(maskId(GUARDIAN_NID));
        expect(father).not.toContain(GUARDIAN_NID);
        expect(father).toContain(h.t('patients.register.review.yes'));
        expect(mother).toContain('Sara Ali');
        expect(mother).toContain(h.t('patients.register.relationship.MOTHER'));
        expect(mother).toContain(maskId('A1234567'));
        expect(mother).not.toContain('A1234567');
        expect(mother).toContain(h.t('patients.register.review.no'));
        expect(testId(h.el, 'review')!.textContent).not.toContain('patients.');
      });
    }

    it('review follows edits made after it was shown (no earlier copy)', async () => {
      const h = await setUpRegisterPage(RegisterPage, '/patients/register');
      await onReview(h, fillChildWithTwoGuardians);
      const store = h.store();
      store.contact.patchValue({ city: 'المهندسين' });
      store.guardians.at(0).patchValue({ nameAr: 'محمود محمد' });
      await h.stable();
      expect(testId(h.el, 'review-address')!.textContent).toContain('المهندسين');
      expect(testId(h.el, 'review-guardians')!.textContent).toContain('محمود محمد');
      store.guardians.removeAt(1);
      await h.stable();
      expect(h.el.querySelectorAll('[data-testid="review-guardian"]').length).toBe(1);
      click(h.el, 'register');
      const body = h.backend.expectOne(URL).request.body;
      expect(body.address.city).toBe('المهندسين');
      expect(body.guardians.length).toBe(1);
      expect(body.guardians[0].nameAr).toBe('محمود محمد');
    });

    it('Edit on Address and Guardians goes back to their steps', async () => {
      const h = await setUpRegisterPage(RegisterPage, '/patients/register');
      await onReview(h, fillChildWithTwoGuardians);
      click(h.el, 'edit-address');
      await h.stable();
      expect(selectedHeader(h)).toContain(h.t('patients.register.steps.contact'));
      h.page().goTo('review');
      await h.stable();
      click(h.el, 'edit-guardians');
      await h.stable();
      expect(selectedHeader(h)).toContain(h.t('patients.register.steps.guardians'));
    });

    it('an adult has an Address section but no Guardians section', async () => {
      const h = await setUpRegisterPage(RegisterPage, '/patients/register');
      await onReview(h);
      expect(testId(h.el, 'review-address')).not.toBeNull();
      expect(testId(h.el, 'review-guardians')).toBeNull();
    });
  });
});
