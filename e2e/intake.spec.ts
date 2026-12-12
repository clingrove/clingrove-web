import { createHash } from 'node:crypto';

import { Page, Route, expect, test } from '@playwright/test';

/**
 * Self check-in app (LLD-PAT-02 §2, §5, §8) on a phone viewport, in Arabic and English, backend
 * stubbed: QR → invisible CAPTCHA → who → typed form(s) → consent → result per person.
 */

const API = '**/api/v1/public/intake';
const CENTER_TOKEN = 'AbCdEf0123456789_-xyz';
const SESSION = 'intake-session-token-e2e';
const SECRET = 1234;
const ADULT_NID = '29005150100191';
const NAME_AR = 'محمد أحمد علي';
const MOBILE = '01012345678';

function challenge() {
  const salt = `a1b2c3?expires=${Math.floor(Date.now() / 1000) + 300}`;
  return {
    algorithm: 'SHA-256',
    challenge: createHash('sha256')
      .update(salt + SECRET)
      .digest('hex'),
    maxnumber: 5000,
    salt,
    signature: 'e'.repeat(64),
  };
}

interface Seen {
  sessions: { centerToken: string; number: number }[];
  submissions: { session: string | null; body: { patients: unknown[] } }[];
}

async function stubBackend(
  page: Page,
  results: { result: 'REGISTERED' | 'GO_TO_DESK'; mrn: string | null }[] = [
    { result: 'REGISTERED', mrn: '0000123-4' },
  ],
): Promise<Seen> {
  const seen: Seen = { sessions: [], submissions: [] };
  await page.route('**/api/**', (route) => route.fulfill({ status: 404 }));
  await page.route(`${API}/centers/resolve`, (route) =>
    route.fulfill({
      json: { centerId: 'c1', nameAr: 'مركز النيل', nameEn: 'Nile Center', locales: ['ar', 'en'] },
    }),
  );
  await page.route(`${API}/captcha`, (route) => route.fulfill({ json: challenge() }));
  await page.route(`${API}/sessions`, (route) => {
    const body = route.request().postDataJSON() as { centerToken: string; captchaSolution: string };
    const solved = JSON.parse(Buffer.from(body.captchaSolution, 'base64').toString('utf8'));
    seen.sessions.push({ centerToken: body.centerToken, number: solved.number });
    return route.fulfill({
      status: 201,
      json: { sessionToken: SESSION, expiresAt: new Date(Date.now() + 1_800_000).toISOString() },
    });
  });
  await page.route(`${API}/reference/*`, (route: Route) => {
    const list = route.request().url().split('/').pop();
    const lists: Record<string, unknown[]> = {
      governorates: [{ code: '01', nameAr: 'القاهرة', nameEn: 'Cairo' }],
      nationalities: [
        { code: 'EG', nameAr: 'مصر', nameEn: 'Egypt' },
        { code: 'SD', nameAr: 'السودان', nameEn: 'Sudan' },
      ],
    };
    return route.fulfill({ json: lists[list ?? ''] ?? [] });
  });
  await page.route(`${API}/transliterate`, (route) =>
    route.fulfill({ json: { nameEn: 'Mohamed Ahmed Ali' } }),
  );
  await page.route(`${API}/submissions`, async (route) => {
    seen.submissions.push({
      session: await route.request().headerValue('x-intake-session'),
      body: route.request().postDataJSON(),
    });
    return route.fulfill({ json: { results } });
  });
  return seen;
}

async function useLanguage(page: Page, lang: 'ar' | 'en'): Promise<void> {
  if ((await page.locator('html').getAttribute('lang')) !== lang) {
    await page.getByTestId('language').click();
  }
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
}

const field = (page: Page, id: string) => page.getByTestId(id).locator('input, select').first();

async function start(page: Page, lang: 'ar' | 'en', who: 'who-me' | 'who-children') {
  await page.goto(`/c/${CENTER_TOKEN}`);
  await useLanguage(page, lang);
  await expect(page.getByTestId('center-name')).toHaveText(
    lang === 'ar' ? 'مركز النيل' : 'Nile Center',
  );
  // The invisible CAPTCHA runs on the welcome page; Start is enabled once it is solved.
  await expect(page.getByTestId('start')).toBeEnabled();
  await page.getByTestId('start').click();
  await page.getByTestId(who).click();
}

async function fillContact(page: Page): Promise<void> {
  await field(page, 'mobile').fill(MOBILE);
  await field(page, 'governorate').selectOption('01');
}

/** No camera, no file input, and nothing personal left in browser storage. */
async function expectNothingStored(page: Page): Promise<void> {
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  const state = await page.evaluate(() => ({
    stored: JSON.stringify({ ...localStorage, ...sessionStorage }),
    cookies: document.cookie,
    camera: (window as unknown as { cameraAsked?: boolean }).cameraAsked ?? false,
  }));
  for (const secret of [SESSION, NAME_AR, MOBILE, ADULT_NID, CENTER_TOKEN]) {
    expect(state.stored).not.toContain(secret);
    expect(state.cookies).not.toContain(secret);
  }
  expect(state.camera).toBe(false);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    if (devices) {
      devices.getUserMedia = () => {
        (window as unknown as { cameraAsked?: boolean }).cameraAsked = true;
        return Promise.reject(new Error('no camera'));
      };
    }
  });
});

for (const lang of ['ar', 'en'] as const) {
  test(`${lang}: I register myself and see my MRN`, async ({ page }) => {
    const seen = await stubBackend(page);
    await start(page, lang, 'who-me');

    await field(page, 'national-id').fill(ADULT_NID);
    // Gender and date of birth come from the National ID and are locked.
    await expect(field(page, 'gender')).toBeDisabled();
    await expect(field(page, 'date-of-birth')).toHaveValue('1990-05-15');
    await field(page, 'name-ar').fill(NAME_AR);
    await field(page, 'name-ar').blur();
    // English name suggested from the Arabic one.
    await expect(field(page, 'name-en')).toHaveValue('Mohamed Ahmed Ali');
    await expect(page.getByTestId('name-suggested')).toBeVisible();
    await fillContact(page);
    await field(page, 'emergency-name').fill('Sara Ahmed');
    await field(page, 'emergency-relationship').fill(lang === 'ar' ? 'أخت' : 'Sister');
    await field(page, 'emergency-mobile').fill('01112345678');
    await page.getByTestId('next').click();

    await expect(page.getByTestId('consent-text')).toBeVisible();
    await page.getByTestId('submit').click();
    await expect(page.getByTestId('consent-error')).toBeVisible();
    await page.getByTestId('consent-check').check();
    await page.getByTestId('submit').click();

    await expect(page.getByTestId('mrn')).toHaveText('0000123-4');
    expect(seen.sessions).toEqual([{ centerToken: CENTER_TOKEN, number: SECRET }]);
    expect(seen.submissions).toHaveLength(1);
    expect(seen.submissions[0].session).toBe(SESSION);
    expect(seen.submissions[0].body.patients).toHaveLength(1);
    await expectNothingStored(page);
  });

  test(`${lang}: a guardian registers two children; one is sent to the desk`, async ({ page }) => {
    const seen = await stubBackend(page, [
      { result: 'REGISTERED', mrn: '0000200-1' },
      { result: 'GO_TO_DESK', mrn: null },
    ]);
    await start(page, lang, 'who-children');

    for (const [i, name] of ['ليلى محمد', 'يوسف محمد'].entries()) {
      await expect(page.getByTestId('person')).toHaveAttribute('data-index', String(i));
      await field(page, 'id-type').selectOption('NO_ID_MINOR');
      await field(page, 'name-ar').fill(name);
      await field(page, 'name-en').fill(i === 0 ? 'Laila Mohamed' : 'Youssef Mohamed');
      await field(page, 'gender').selectOption(i === 0 ? 'FEMALE' : 'MALE');
      await field(page, 'date-of-birth').fill('2019-04-0' + (i + 1));
      if (i === 0) {
        await fillContact(page);
        await field(page, 'guardian-relationship').selectOption('FATHER');
        await field(page, 'guardian-name-ar').fill(NAME_AR);
        await field(page, 'guardian-mobile').fill(MOBILE);
        await field(page, 'guardian-id-number').fill(ADULT_NID);
        await page.getByTestId('add-child').click();
      } else {
        // The second child got the first child's contact and guardian.
        await expect(field(page, 'guardian-name-ar')).toHaveValue(NAME_AR);
        await expect(field(page, 'mobile')).toHaveValue(MOBILE);
        await page.getByTestId('next').click();
      }
    }

    await page.getByTestId('consent-check').check();
    await page.getByTestId('submit').click();

    await expect(page.getByTestId('result-registered')).toHaveCount(1);
    await expect(page.getByTestId('mrn')).toHaveText('0000200-1');
    const desk = page.getByTestId('result-desk');
    await expect(desk).toHaveCount(1);
    await expect(desk).toContainText(
      lang === 'ar' ? 'من فضلك توجّه إلى الاستقبال' : 'Please go to the desk',
    );
    expect(seen.submissions[0].body.patients).toHaveLength(2);
    await expectNothingStored(page);
  });

  test(`${lang}: an old or tampered QR asks the desk and opens no session`, async ({ page }) => {
    const seen = await stubBackend(page);
    await page.route(`${API}/centers/resolve`, (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/problem+json',
        body: JSON.stringify({ status: 403, code: 'intake.token-invalid' }),
      }),
    );
    await page.goto(`/c/${CENTER_TOKEN}`);
    await useLanguage(page, lang);
    await expect(page.getByTestId('ask-desk')).toHaveAttribute('data-reason', 'token');
    expect(seen.sessions).toHaveLength(0);
  });
}

test('a link without a center token asks the desk', async ({ page }) => {
  await stubBackend(page);
  await page.goto('/');
  await expect(page.getByTestId('ask-desk')).toBeVisible();
});
