import { Page, Route, expect, test } from '@playwright/test';

/**
 * Register a child with two guardians at the desk, then open the record (LLD-PAT-01 §4.4, §6.3;
 * LLD-PAT-03 §7, §8). Backend stubbed; a receptionist session is put in sessionStorage the way the
 * OIDC client keeps it, so no Keycloak is needed. In Arabic (RTL) and English.
 */

const AUTHORITY = 'http://127.0.0.1:8180/realms/clingrove';
const CLIENT_ID = 'clingrove-web';
const CENTER_ID = '11111111-1111-1111-1111-aaaaaaaaaaaa';
const PATIENT_ID = '5d0c2a6e-8f1b-4c3d-9e2a-7b6c5d4e3f21';
const MRN = '0000125-6';
const GUARDIAN_NID = '28503022101235';
const CHILD_AR = 'محمد أحمد محمد';
const FATHER_AR = 'أحمد محمد';
const MOTHER_AR = 'سارة علي';
const CITY = 'الدقي';
const STREET = '12 شارع التحرير';
const MOBILES = ['01001234567', '01012345678', '01112345678'];

/** The fields of the API's GuardianInput; any other name is a 400 (patient-service CLG-221). */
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

function b64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** An unsigned JWT: the app only reads the claims; the gateway (stubbed here) checks tokens. */
function jwt(claims: object): string {
  return `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url(claims)}.e2e`;
}

/** A signed-in receptionist, stored where angular-auth-oidc-client looks for it. */
async function signIn(page: Page, locale: 'ar' | 'en'): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: AUTHORITY,
    aud: CLIENT_ID,
    sub: 'e2e-receptionist',
    iat: now,
    exp: now + 3600,
    name: 'Desk E2E',
    preferred_username: 'desk.e2e',
    locale,
    roles: ['RECEPTIONIST'],
    center_ids: [CENTER_ID],
  };
  const access = jwt(claims);
  const state = {
    authzData: access,
    authnResult: {
      id_token: jwt({ ...claims, nonce: 'e2e' }),
      access_token: access,
      refresh_token: 'e2e-refresh',
      expires_in: 3600,
      token_type: 'Bearer',
    },
    access_token_expires_at: (now + 3600) * 1000,
  };
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key, value), [
    `0-${CLIENT_ID}`,
    JSON.stringify(state),
  ] as const);
  await page.route(`${AUTHORITY}/.well-known/openid-configuration`, (route) =>
    route.fulfill({
      json: {
        issuer: AUTHORITY,
        authorization_endpoint: `${AUTHORITY}/protocol/openid-connect/auth`,
        token_endpoint: `${AUTHORITY}/protocol/openid-connect/token`,
        end_session_endpoint: `${AUTHORITY}/protocol/openid-connect/logout`,
        jwks_uri: `${AUTHORITY}/protocol/openid-connect/certs`,
      },
    }),
  );
}

interface Seen {
  registration: { guardians: Record<string, unknown>[]; [key: string]: unknown } | null;
  urls: string[];
}

async function stubBackend(page: Page): Promise<Seen> {
  const seen: Seen = { registration: null, urls: [] };
  page.on('request', (request) => seen.urls.push(request.url()));
  // Routes added later win: the catch-alls first.
  await page.route('http://127.0.0.1:8180/**', (route) => route.abort());
  await page.route('**/api/**', (route) => route.fulfill({ status: 404 }));
  await page.route('**/api/v1/patients/transliterate', (route) =>
    route.fulfill({ json: { nameEn: 'Mohamed Ahmed Mohamed' } }),
  );
  await page.route('**/api/v1/patients', (route: Route) => {
    if (route.request().method() !== 'POST') {
      return route.fulfill({ status: 404 });
    }
    seen.registration = route.request().postDataJSON();
    return route.fulfill({
      status: 201,
      json: {
        patientId: PATIENT_ID,
        mrn: MRN,
        status: 'REGISTERED',
        fromProvisional: false,
        linkedProvisionalPatientId: null,
      },
    });
  });
  await page.route('**/api/v1/patients/reference/payers', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/patients/search', (route) =>
    route.fulfill({
      json: {
        content: [
          {
            id: PATIENT_ID,
            status: 'REGISTERED',
            fullNameAr: CHILD_AR,
            fullNameEn: 'Mohamed Ahmed Mohamed',
            gender: 'MALE',
            dateOfBirth: '2020-05-01',
            mobile: '+201001234567',
            mrn: MRN,
            nationalIdMasked: null,
            passportMasked: null,
            passportCountry: null,
            registeredCenterId: CENTER_ID,
            provisionalExpiresAt: null,
          },
        ],
      },
    }),
  );
  await page.route(`**/api/v1/patients/${PATIENT_ID}`, (route) =>
    route.fulfill({
      json: {
        id: PATIENT_ID,
        status: 'REGISTERED',
        mrn: MRN,
        fullNameAr: CHILD_AR,
        fullNameEn: 'Mohamed Ahmed Mohamed',
        gender: 'MALE',
        dateOfBirth: '2020-05-01',
        nationalityCode: 'EG',
        identityKind: 'NO_ID_MINOR',
        nationalIdMasked: null,
        passportMasked: null,
        passportCountry: null,
        maritalStatus: null,
        occupation: null,
        mobile: '+201001234567',
        address: { governorateCode: 'GIZ', city: CITY, address: STREET },
        referralSourceId: null,
        registeredCenterId: CENTER_ID,
        registeredVia: 'DESK_FORM',
        registeredAt: new Date().toISOString(),
        provisionalExpiresAt: null,
        inactiveReason: null,
        inactiveAt: null,
        dateOfDeath: null,
        adultUpdateDue: false,
        version: 1,
      },
    }),
  );
  // The guardians as the server saved them: what the registration sent, ID masked.
  await page.route(`**/api/v1/patients/${PATIENT_ID}/guardians`, (route) =>
    route.fulfill({
      json: (seen.registration?.guardians ?? []).map((g, i) => ({
        guardianId: `g${i + 1}`,
        patientId: PATIENT_ID,
        relationship: g['relationship'],
        relationshipNote: g['relationshipNote'] ?? null,
        fullNameAr: g['nameAr'],
        fullNameEn: g['nameEn'] ?? null,
        mobile: `+2${g['mobile']}`,
        idType: g['idType'],
        idMasked: mask(String(g['idNumber'])),
        guardianPatientId: null,
        primary: g['primary'] === true,
        active: true,
        endedAt: null,
      })),
    }),
  );
  return seen;
}

function mask(value: string): string {
  return value.slice(0, 1) + '*'.repeat(value.length - 4) + value.slice(-3);
}

/** The visible input or select with this server field name. */
function field(page: Page, name: string) {
  return page.locator(`*[name='${name}']`).filter({ visible: true });
}

async function next(page: Page): Promise<void> {
  await page.getByTestId('next').locator('visible=true').click();
}

for (const lang of ['ar', 'en'] as const) {
  test(`${lang}: registers a child with two guardians and opens the record`, async ({ page }) => {
    await signIn(page, lang);
    const seen = await stubBackend(page);

    await page.goto('/patients/register');
    await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');

    // Identity: a child without ID (the only center is taken).
    await field(page, 'identity.kind').selectOption('NO_ID_MINOR');
    await next(page);

    // Personal.
    await field(page, 'nameAr').fill(CHILD_AR);
    await field(page, 'nameEn').fill('Mohamed Ahmed Mohamed');
    await field(page, 'gender').selectOption('MALE');
    await field(page, 'dateOfBirth').fill('2020-05-01');
    await next(page);

    // Contact and address.
    await field(page, 'mobile').fill(MOBILES[0]);
    await field(page, 'address.governorateCode').selectOption('GIZ');
    await field(page, 'address.city').fill(CITY);
    await field(page, 'address.address').fill(STREET);
    await next(page);

    // Guardians: the step opens with one empty card for the father (National ID); the mother
    // (passport) is added.
    await expect(page.getByTestId('guardian')).toHaveCount(1);
    await field(page, 'guardians[0].relationship').selectOption('FATHER');
    await field(page, 'guardians[0].nameAr').fill(FATHER_AR);
    await field(page, 'guardians[0].mobile').fill(MOBILES[1]);
    await field(page, 'guardians[0].idNumber').fill(GUARDIAN_NID);
    await page.getByTestId('add-guardian').click();
    await field(page, 'guardians[1].relationship').selectOption('MOTHER');
    await field(page, 'guardians[1].nameAr').fill(MOTHER_AR);
    await field(page, 'guardians[1].nameEn').fill('Sara Ali');
    await field(page, 'guardians[1].mobile').fill(MOBILES[2]);
    await field(page, 'guardians[1].idType').selectOption('PASSPORT');
    await field(page, 'guardians[1].idNumber').fill('A1234567');
    await field(page, 'guardians[1].idCountry').selectOption('JO');
    await field(page, 'guardians[1].dateOfBirth').fill('1988-04-03');
    await next(page);

    // Coverage: self-pay. Consent.
    await next(page);
    await page.getByTestId('consent-data').check();
    await next(page);

    // Review: the address and both guardians, IDs masked.
    const address = page.getByTestId('review-address');
    await expect(address).toContainText(lang === 'ar' ? 'الجيزة' : 'Giza');
    await expect(address).toContainText(CITY);
    await expect(address).toContainText(STREET);
    const guardians = page.getByTestId('review-guardian');
    await expect(guardians).toHaveCount(2);
    await expect(guardians.nth(0)).toContainText(FATHER_AR);
    await expect(guardians.nth(0)).toContainText(MOBILES[1]);
    await expect(guardians.nth(1)).toContainText('Sara Ali');
    await expect(page.getByTestId('review')).not.toContainText(GUARDIAN_NID);
    await expect(page.getByTestId('review')).not.toContainText('A1234567');

    await page.getByTestId('register').click();
    await expect(page).toHaveURL(/\/patients$/);

    // POST /api/v1/patients carried guardians[] with the API's field names.
    const body = seen.registration!;
    expect(body).not.toBeNull();
    expect(body['identity']).toEqual({ kind: 'NO_ID_MINOR' });
    expect(body['address']).toEqual({ governorateCode: 'GIZ', city: CITY, address: STREET });
    expect(body.guardians).toEqual([
      {
        relationship: 'FATHER',
        nameAr: FATHER_AR,
        mobile: MOBILES[1],
        idType: 'NATIONAL_ID',
        idNumber: GUARDIAN_NID,
        primary: true,
      },
      {
        relationship: 'MOTHER',
        nameAr: MOTHER_AR,
        nameEn: 'Sara Ali',
        mobile: MOBILES[2],
        idType: 'PASSPORT',
        idNumber: 'A1234567',
        idCountry: 'JO',
        dateOfBirth: '1988-04-03',
        primary: false,
      },
    ]);
    for (const g of body.guardians) {
      expect(Object.keys(g).filter((k) => !API_GUARDIAN_FIELDS.includes(k))).toEqual([]);
    }

    // Back on the search by MRN: open the record, then its Guardians tab.
    await page.getByTestId('open-patient').first().click();
    await expect(page).toHaveURL(new RegExp(`/patients/${PATIENT_ID}$`));
    await expect(page.getByTestId('patient-mrn')).toHaveText(MRN);
    await page.getByTestId('tab-guardians').click();
    const cards = page.getByTestId('guardian-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText(FATHER_AR);
    await expect(cards.nth(0).getByTestId('guardian-primary')).toBeVisible();
    await expect(cards.nth(1)).toContainText(lang === 'ar' ? MOTHER_AR : 'Sara Ali');
    await expect(page.getByTestId('guardian-id').nth(0)).toHaveText(mask(GUARDIAN_NID));

    // No patient data in any URL, nor in browser storage.
    const personal = [CHILD_AR, FATHER_AR, MOTHER_AR, GUARDIAN_NID, 'A1234567', CITY, ...MOBILES];
    const leaks = (text: string) =>
      personal.filter((p) => text.includes(p) || text.includes(encodeURIComponent(p)));
    expect(seen.urls.flatMap(leaks)).toEqual([]);
    const stored = await page.evaluate(() =>
      [...Object.values({ ...localStorage }), ...Object.values({ ...sessionStorage })].join('\n'),
    );
    expect(leaks(stored)).toEqual([]);
  });
}
