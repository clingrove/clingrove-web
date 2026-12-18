import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';
import { problemDetailsInterceptor } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { ADULT_NID, challengeFor, nextRequest, translocoTesting, waitFor } from '../testing';
import { CheckInPage } from './check-in-page';
import { INTAKE_API, SESSION_HEADER } from './intake-api';
import { IntakeStore } from './intake.store';

const TOKEN = 'centerTokenABC';
const SESSION = 'session-token-123';
const CENTER = {
  centerId: 'c1',
  nameAr: 'مركز النيل',
  nameEn: 'Nile Center',
  locales: ['ar', 'en'],
};
const GOVERNORATES = [{ code: '01', nameAr: 'القاهرة', nameEn: 'Cairo' }];

async function setUp(lang: 'ar' | 'en' = 'ar') {
  localStorage.clear();
  sessionStorage.clear();
  TestBed.configureTestingModule({
    imports: [CheckInPage, translocoTesting()],
    providers: [
      provideZonelessChangeDetection(),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  TestBed.inject(LanguageService).use(lang, false);
  const fixture: ComponentFixture<CheckInPage> = TestBed.createComponent(CheckInPage);
  fixture.componentRef.setInput('centerToken', TOKEN);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const backend = TestBed.inject(HttpTestingController);
  const transloco = TestBed.inject(TranslocoService);
  const byId = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const store = fixture.debugElement.injector.get(IntakeStore);
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const shows = async (id: string) =>
    waitFor(() => {
      fixture.detectChanges();
      return byId(id) !== null;
    });
  return {
    fixture,
    el,
    backend,
    byId,
    store,
    settle,
    shows,
    t: (k: string) => transloco.translate(k),
  };
}

type Harness = Awaited<ReturnType<typeof setUp>>;

/** Resolve, CAPTCHA, session and reference lists, as the backend answers them. */
async function openSession(h: Harness, secret = 321): Promise<void> {
  (await nextRequest(h.backend, 'POST', `${INTAKE_API}/centers/resolve`)).flush(CENTER);
  (await nextRequest(h.backend, 'GET', `${INTAKE_API}/captcha`)).flush(await challengeFor(secret));
  const session = await nextRequest(h.backend, 'POST', `${INTAKE_API}/sessions`);
  expect(session.request.body.centerToken).toBe(TOKEN);
  expect(JSON.parse(atob(session.request.body.captchaSolution)).number).toBe(secret);
  session.flush(
    { sessionToken: SESSION, expiresAt: '2026-12-12T12:30:00Z' },
    { status: 201, statusText: 'Created' },
  );
  for (const list of ['governorates', 'nationalities', 'payers', 'referral-sources']) {
    const req = await nextRequest(h.backend, 'GET', `${INTAKE_API}/reference/${list}`);
    expect(req.request.headers.get(SESSION_HEADER)).toBe(SESSION);
    req.flush(list === 'governorates' ? GOVERNORATES : []);
  }
  await waitFor(() => h.store.sessionReady());
  await h.settle();
}

function fillAdult(h: Harness): void {
  const p = h.store.current()!;
  p.identity.patchValue({ nationalId: ADULT_NID });
  p.personal.patchValue({ nameAr: 'محمد أحمد علي', nameEn: 'Mohamed Ahmed Ali' });
  p.contact.patchValue({ mobile: '01012345678', governorateCode: '01' });
  p.emergency.patchValue({ name: 'Sara', relationship: 'Sister', mobile: '01112345678' });
}

async function toConsent(h: Harness): Promise<void> {
  h.byId('start')!.click();
  await h.settle();
  h.byId('who-me')!.click();
  await h.settle();
  fillAdult(h);
  h.byId('next')!.click();
  await h.settle();
  (h.byId('consent-check') as HTMLInputElement).click();
  await h.settle();
}

describe('CheckInPage', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  for (const lang of ['ar', 'en'] as const) {
    describe(`person form (${lang})`, () => {
      async function onForm(): Promise<Harness> {
        const h = await setUp(lang);
        await openSession(h);
        h.byId('start')!.click();
        await h.settle();
        h.byId('who-me')!.click();
        await h.settle();
        expect(document.documentElement.dir).toBe(lang === 'ar' ? 'rtl' : 'ltr');
        return h;
      }

      it('an adult without an emergency contact goes on to consent', async () => {
        const h = await onForm();
        expect(h.byId('emergency')!.textContent).toContain(
          lang === 'ar' ? '(اختياري)' : '(optional)',
        );
        fillAdult(h);
        h.store.current()!.emergency.patchValue({ name: '', relationship: '', mobile: '' });
        h.byId('next')!.click();
        await h.settle();
        expect(h.byId('consent-check')).not.toBeNull();
      });

      it('a partly filled emergency contact needs the other fields', async () => {
        const h = await onForm();
        fillAdult(h);
        h.store.current()!.emergency.patchValue({ relationship: '', mobile: '' });
        h.byId('next')!.click();
        await h.settle();
        expect(h.byId('consent-check')).toBeNull();
        const error = h
          .byId('emergency-relationship')!
          .querySelector('[data-testid="input-error"]');
        expect(error?.textContent?.trim()).toBe(h.t('errors.validation.not-blank'));
      });

      it('hides and clears marital status and occupation for a child', async () => {
        const h = await onForm();
        fillAdult(h);
        await h.settle();
        expect(h.byId('marital-status')).not.toBeNull();
        h.store.current()!.personal.patchValue({ occupation: 'Engineer' });
        h.store.current()!.identity.patchValue({ choice: 'NO_ID_MINOR' });
        await h.settle();
        expect(h.byId('marital-status')).toBeNull();
        expect(h.byId('occupation')).toBeNull();
        expect(h.store.current()!.personal.getRawValue().occupation).toBe('');
        h.store.current()!.identity.patchValue({ choice: 'NATIONAL_ID', nationalId: ADULT_NID });
        await h.settle();
        expect(h.byId('occupation')).not.toBeNull();
      });
    });
  }

  it('shows the center, solves the CAPTCHA unseen and then lets the patient start', async () => {
    const h = await setUp();
    (await nextRequest(h.backend, 'POST', `${INTAKE_API}/centers/resolve`)).flush(CENTER);
    await h.shows('welcome');
    expect(h.byId('center-name')!.textContent).toContain('مركز النيل');
    expect((h.byId('start') as HTMLButtonElement).disabled).toBeTrue();
    (await nextRequest(h.backend, 'GET', `${INTAKE_API}/captcha`)).flush(await challengeFor(42));
    const session = await nextRequest(h.backend, 'POST', `${INTAKE_API}/sessions`);
    session.flush({ sessionToken: SESSION, expiresAt: 'x' });
    for (const list of ['governorates', 'nationalities', 'payers', 'referral-sources']) {
      (await nextRequest(h.backend, 'GET', `${INTAKE_API}/reference/${list}`)).flush([]);
    }
    await waitFor(() => h.store.sessionReady());
    await h.settle();
    expect((h.byId('start') as HTMLButtonElement).disabled).toBeFalse();
  });

  it('an invalid or old QR asks the desk and opens no session', async () => {
    const h = await setUp();
    (await nextRequest(h.backend, 'POST', `${INTAKE_API}/centers/resolve`)).flush(
      { status: 403, code: 'intake.token-invalid' },
      { status: 403, statusText: 'Forbidden' },
    );
    await h.shows('ask-desk');
    expect(h.byId('ask-desk')!.dataset['reason']).toBe('token');
    expect(h.backend.match(`${INTAKE_API}/captcha`).length).toBe(0);
  });

  it('a refused CAPTCHA is tried once more, then asks the desk', async () => {
    const h = await setUp();
    (await nextRequest(h.backend, 'POST', `${INTAKE_API}/centers/resolve`)).flush(CENTER);
    for (let i = 0; i < 2; i++) {
      (await nextRequest(h.backend, 'GET', `${INTAKE_API}/captcha`)).flush(await challengeFor(5));
      (await nextRequest(h.backend, 'POST', `${INTAKE_API}/sessions`)).flush(
        { status: 403, code: 'intake.captcha-invalid' },
        { status: 403, statusText: 'Forbidden' },
      );
    }
    await h.shows('ask-desk');
    expect(h.store.sessionReady()).toBeFalse();
  });

  it('shows the step, and after Next on an incomplete form says fields above need fixing', async () => {
    const h = await setUp();
    await openSession(h);
    h.byId('start')!.click();
    await h.settle();
    expect(h.byId('step')!.textContent).toContain('1');
    h.byId('who-me')!.click();
    await h.settle();
    expect(h.byId('step')!.textContent).toContain('2');
    expect(h.byId('step')!.textContent).not.toContain('intake.');
    expect(h.byId('form-invalid')).toBeNull();
    h.byId('next')!.click();
    await h.settle();
    expect(h.byId('person')).not.toBeNull();
    expect(h.byId('form-invalid')!.getAttribute('role')).toBeNull();
    expect(h.byId('form-invalid')!.querySelector('[role="alert"]')).not.toBeNull();
    // Focus moves to the first field that needs fixing: the National ID, at the top.
    expect(document.activeElement).toBe(h.byId('national-id')!.querySelector('input'));
    fillAdult(h);
    await h.settle();
    expect(h.byId('form-invalid')).toBeNull();
    h.byId('next')!.click();
    await h.settle();
    expect(h.byId('step')!.textContent).toContain('3');
  });

  it('registers me and shows my MRN; the session token goes only in the header', async () => {
    const h = await setUp();
    await openSession(h);
    await toConsent(h);
    expect(h.byId('consent-text')!.textContent!.length).toBeGreaterThan(50);
    h.byId('submit')!.click();
    const req = await nextRequest(h.backend, 'POST', `${INTAKE_API}/submissions`);
    expect(req.request.headers.get(SESSION_HEADER)).toBe(SESSION);
    expect(req.request.body.consent).toEqual({ granted: true, textVersion: 1 });
    expect(req.request.body.patients.length).toBe(1);
    expect(req.request.body.patients[0].identity).toEqual({
      kind: 'NATIONAL_ID',
      number: ADULT_NID,
    });
    req.flush({ results: [{ result: 'REGISTERED', mrn: '0000123-4' }] });
    await h.shows('result');
    expect(h.byId('mrn')!.textContent).toContain('0000123-4');
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(SESSION);
  });

  it('GO_TO_DESK shows only "Please go to the desk"', async () => {
    const h = await setUp('en');
    await openSession(h);
    await toConsent(h);
    h.byId('submit')!.click();
    (await nextRequest(h.backend, 'POST', `${INTAKE_API}/submissions`)).flush({
      results: [{ result: 'GO_TO_DESK', mrn: null }],
    });
    await h.shows('result-desk');
    const card = h.byId('result-desk')!;
    expect(card.textContent).toContain('Please go to the desk');
    expect(card.textContent).not.toMatch(/duplicate|registered|exists/i);
    expect(h.byId('mrn')).toBeNull();
  });

  it('a field error opens the person’s form with the server message', async () => {
    const h = await setUp('en');
    await openSession(h);
    await toConsent(h);
    h.byId('submit')!.click();
    (await nextRequest(h.backend, 'POST', `${INTAKE_API}/submissions`)).flush(
      {
        status: 400,
        code: 'common.validation-failed',
        errors: [
          {
            field: 'patients[0].mobile',
            code: 'validation.egyptian-mobile',
            message: 'Bad mobile',
          },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await h.shows('person');
    expect(h.byId('mobile')!.textContent).toContain('Bad mobile');
  });

  it('an expired session asks the desk', async () => {
    const h = await setUp();
    await openSession(h);
    await toConsent(h);
    h.byId('submit')!.click();
    (await nextRequest(h.backend, 'POST', `${INTAKE_API}/submissions`)).flush(
      { status: 401, code: 'intake.session-expired' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await h.shows('ask-desk');
    expect(h.byId('ask-desk')!.dataset['reason']).toBe('expired');
  });

  it('suggests the English name from the Arabic one', async () => {
    const h = await setUp();
    await openSession(h);
    h.byId('start')!.click();
    await h.settle();
    h.byId('who-me')!.click();
    await h.settle();
    const input = h.byId('name-ar')!.querySelector('input')!;
    input.value = 'محمد أحمد';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    const req = await nextRequest(h.backend, 'POST', `${INTAKE_API}/transliterate`);
    expect(req.request.body).toEqual({ nameAr: 'محمد أحمد' });
    expect(req.request.headers.get(SESSION_HEADER)).toBe(SESSION);
    req.flush({ nameEn: 'Mohamed Ahmed' });
    await h.shows('name-suggested');
    expect(h.store.current()!.personal.controls.nameEn.value).toBe('Mohamed Ahmed');
  });

  it('a guardian adds children up to six', async () => {
    const h = await setUp();
    await openSession(h);
    h.byId('start')!.click();
    await h.settle();
    h.byId('who-children')!.click();
    await h.settle();
    const fill = () => {
      const p = h.store.current()!;
      p.identity.patchValue({ choice: 'NO_ID_MINOR' });
      p.personal.patchValue({
        nameAr: 'ليلى محمد',
        nameEn: 'Laila Mohamed',
        gender: 'FEMALE',
        dateOfBirth: '2020-01-01',
      });
      p.contact.patchValue({ mobile: '01012345678', governorateCode: '01' });
      p.guardian.patchValue({
        relationship: 'MOTHER',
        nameAr: 'منى علي',
        mobile: '01012345678',
        idNumber: ADULT_NID,
      });
    };
    for (let i = 0; i < 5; i++) {
      fill();
      expect(h.store.addChild()).toBeTrue();
    }
    await h.settle();
    expect(h.store.people().length).toBe(6);
    expect(h.byId('add-child')).toBeNull();
    expect(h.store.current()!.guardian.getRawValue().nameAr).toBe('منى علي');
  });
});
