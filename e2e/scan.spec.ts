import { Page, expect, test } from '@playwright/test';

/**
 * Phone scan page (LLD-PAT-01 §4.3) on a phone viewport, backend stubbed: the receptionist
 * photographs the ID's front and back, previews them and sends them with the pairing token.
 */

const SESSION_ID = '0b8f6b2e-3c1a-4d55-9a3e-6f1d2c3b4a59';
const ORG_ID = '7c2a1f0e-5b4d-4e3c-8a2b-1d0e9f8c7b6a';
const TOKEN = `${SESSION_ID}.${ORG_ID}.${'A'.repeat(43)}`;
const UPLOAD = `**/api/v1/scan-sessions/${SESSION_ID}/upload`;

/** A 1×1 PNG. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function stubBackend(page: Page): Promise<void> {
  // No Keycloak in this test: the login check fails fast and the public page still works.
  await page.route('http://127.0.0.1:8180/**', (route) => route.abort());
  await page.route('**/api/**', (route) => route.fulfill({ status: 404 }));
}

/** For each side: the card outline and hints, then the photo, its preview and "Use this photo". */
async function takePhotos(page: Page): Promise<void> {
  for (const side of ['front', 'back']) {
    await expect(page.getByTestId(`frame-${side}`)).toBeVisible();
    await expect(page.getByTestId(`hints-${side}`).locator('li')).toHaveCount(3);
    await page.getByTestId(`input-${side}`).setInputFiles({
      name: `${side}.png`,
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect(page.getByTestId(`preview-${side}`)).toBeVisible();
    // The 1×1 test photo is too small: a warning, but it can still be used.
    await expect(page.getByTestId(`warning-${side}-small`)).toBeVisible();
    await page.getByTestId(`use-${side}`).click();
  }
  await expect(page.getByTestId('scan-send')).toBeEnabled();
}

test.beforeEach(async ({ page }) => stubBackend(page));

test('captures front and back, uploads them with the pairing token, shows done', async ({
  page,
}) => {
  let upload: { token: string | null; auth: string | null; body: string } | null = null;
  await page.route(UPLOAD, async (route) => {
    const request = route.request();
    upload = {
      token: await request.headerValue('x-pairing-token'),
      auth: await request.headerValue('authorization'),
      body: request.postDataBuffer()?.toString('latin1') ?? '',
    };
    await route.fulfill({ json: { id: SESSION_ID, status: 'COMPLETED' } });
  });

  await page.goto(`/scan/${TOKEN}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // Public page: no shell, no menu, no login.
  await expect(page.getByTestId('shell-menu')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/scan/${TOKEN}$`));
  await expect(page.getByTestId('scan-send')).toBeDisabled();

  await takePhotos(page);
  await page.getByTestId('scan-send').click();
  await expect(page.getByTestId('scan-done')).toBeVisible();

  expect(upload).not.toBeNull();
  const sent = upload!;
  expect(sent.token).toBe(TOKEN);
  expect(sent.auth).toBeNull();
  expect(sent.body).toContain('name="front"');
  expect(sent.body).toContain('name="back"');

  // Nothing of the photos is left in the page or in browser storage.
  await expect(page.locator('img')).toHaveCount(0);
  const stored = await page.evaluate(async () => {
    const values = [...Object.values({ ...localStorage }), ...Object.values({ ...sessionStorage })];
    const databases = (await indexedDB.databases?.()) ?? [];
    const caches = 'caches' in window ? await window.caches.keys() : [];
    return { values, databases: databases.length, caches: caches.length };
  });
  expect(stored.values.some((v) => /image|base64|blob:/i.test(v))).toBe(false);
  expect(stored.databases).toBe(0);
  expect(stored.caches).toBe(0);
});

test('a used QR code asks for a new one on the desk', async ({ page }) => {
  await page.route(UPLOAD, (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 409, code: 'scan.pairing-used' }),
    }),
  );
  await page.goto(`/scan/${TOKEN}`);
  await takePhotos(page);
  await page.getByTestId('scan-send').click();
  await expect(page.getByTestId('scan-problem')).toBeVisible();
  await expect(page.getByTestId('scan-send')).toHaveCount(0);
  await expect(page.getByTestId('preview-front')).toHaveCount(0);
});

test('a malformed link says so', async ({ page }) => {
  await page.goto('/scan/not-a-token');
  await expect(page.getByTestId('scan-invalid')).toBeVisible();
  await expect(page.getByTestId('input-front')).toHaveCount(0);
});
