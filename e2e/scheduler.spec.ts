import AxeBuilder from '@axe-core/playwright';
import { Page, expect, test } from '@playwright/test';

import ar from '../projects/clinic/public/assets/i18n/ar.json';
import en from '../projects/clinic/public/assets/i18n/en.json';

/**
 * The scheduling pages in Arabic (RTL) and English, on the in-memory fake API of the development
 * build: the whole flow from the hours to "Needs rebooking", the automatic refresh, and
 * accessibility (axe, keyboard, contrast, 200% zoom). Only the login and the list of centers are
 * stubbed. The clock is fixed, since the fake data is relative to today.
 */

const AUTHORITY = 'http://127.0.0.1:8180/realms/clingrove';
const CLIENT_ID = 'clingrove-web';
const CENTER = { id: 'center-maadi', nameAr: 'مركز المعادي', nameEn: 'Maadi Center' };
/** The fake API has no hours for this one. */
const EMPTY = { id: 'fake-center-empty', nameAr: 'مركز الدقي', nameEn: 'Dokki Center' };
/** Sunday 1 March 2026, 11:00 in Cairo. */
const NOW = new Date('2026-03-01T09:00:00Z');
/** Tuesday: sara has two appointments. */
const TUESDAY = '2026-03-03';

const TEXTS = { ar: ar.scheduler, en: en.scheduler };
const DOCTORS = {
  ar: { sara: 'سارة نبيل', mona: 'منى رفعت' },
  en: { sara: 'Sara Nabil', mona: 'Mona Refaat' },
};

type Lang = 'ar' | 'en';

function jwt(claims: object): string {
  const b64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url(claims)}.e2e`;
}

/** Opens a page of the app, signed in the way angular-auth-oidc-client keeps a session. */
async function open(
  page: Page,
  path: string,
  lang: Lang,
  { centers = [CENTER], roles = ['ORG_ADMIN', 'RECEPTIONIST'] } = {},
): Promise<void> {
  await page.clock.install({ time: NOW });
  const now = Math.floor(NOW.getTime() / 1000);
  const claims = {
    iss: AUTHORITY,
    aud: CLIENT_ID,
    sub: 'e2e-scheduler',
    iat: now,
    exp: now + 36_000,
    name: 'Desk E2E',
    preferred_username: 'desk.e2e',
    locale: lang,
    roles,
    center_ids: centers.map(({ id }) => id),
  };
  const access = jwt(claims);
  const state = {
    authzData: access,
    authnResult: {
      id_token: jwt({ ...claims, nonce: 'e2e' }),
      access_token: access,
      refresh_token: 'e2e-refresh',
      expires_in: 36_000,
      token_type: 'Bearer',
    },
    access_token_expires_at: (now + 36_000) * 1000,
  };
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key, value), [
    `0-${CLIENT_ID}`,
    JSON.stringify(state),
  ] as const);
  // Routes added later win: the catch-alls first.
  await page.route('http://127.0.0.1:8180/**', (route) => route.abort());
  await page.route('**/api/**', (route) => route.fulfill({ status: 404 }));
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
  await page.route('**/api/v1/admin/centers?*', (route) =>
    route.fulfill({ json: { content: centers, totalPages: 1 } }),
  );
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
}

const byId = (page: Page, id: string) => page.getByTestId(id);
const select = (page: Page, id: string) => byId(page, id).locator('select');

/** No finding of WCAG 2.2 A and AA or of axe's best practices. */
async function audit(page: Page, name: string, disabled: string[] = []): Promise<void> {
  // While a button or toast fades it has another color. An endless animation never finishes.
  await page.clock.runFor(1000);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished.catch(() => null)),
    ),
  );
  const { violations } = await new AxeBuilder({ page }).disableRules(disabled).analyze();
  expect
    .soft(
      violations.map(({ id, nodes }) => ({
        id,
        nodes: nodes.map((n) => [n.target.join(' '), n.html.slice(0, 200), n.failureSummary]),
      })),
      name,
    )
    .toEqual([]);
}

/** The page itself does not scroll sideways: only the calendar does, inside its frame. */
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect.soft(overflow).toBeLessThanOrEqual(0);
}

const focusedId = (page: Page) =>
  page.evaluate(() =>
    document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid'),
  );

for (const lang of ['ar', 'en'] as const) {
  const t = TEXTS[lang];

  test.describe(lang, () => {
    test('from the hours to "Needs rebooking"', async ({ page }) => {
      await open(page, '/scheduling/configuration', lang);

      // Center hours: also open on Friday, 10:00 to 14:00.
      const center = page.locator('clg-center-settings-card');
      const friday = center.getByTestId('day').nth(6);
      await friday.getByTestId('day-open').check();
      await friday.getByTestId('from').locator('input').fill('10:00');
      await friday.getByTestId('to').locator('input').fill('14:00');
      await center.getByTestId('save').click();
      await expect(byId(page, 'toast')).toContainText(t.configuration.saved);

      // Doctor hours: mona has none yet; she gets the center's.
      const doctor = page.locator('clg-doctor-hours-card');
      await doctor.locator('select').selectOption('mona');
      await doctor.getByTestId('copy-center').click();
      await expect(doctor.getByTestId('unsaved')).toContainText(t.configuration.unsaved);
      await doctor.getByTestId('save').click();
      await expect(byId(page, 'toast').last()).toContainText(t.configuration.doctor.saved);

      // The schedule, through the menu: the fake keeps the hours until a reload.
      await page.locator('a[href="/scheduling/schedule"]').click();
      await expect(byId(page, 'week-view')).toBeVisible();
      const monaOnFriday = page
        .locator('[data-date="2026-03-06"]')
        .locator('[data-testid="week-cell"][data-id="mona"]');
      await expect(monaOnFriday).not.toHaveAttribute('data-reason');

      // Filter: without pediatrics and dermatology.
      await byId(page, 'doctor-filter-button').click();
      await page.locator('[data-specialty="pediatrics"]').click();
      await page.locator('[data-specialty="dermatology"]').click();
      await page.keyboard.press('Escape');
      await expect(byId(page, 'doctor-name')).toHaveCount(2);

      // Group by doctor.
      await expect(byId(page, 'column-heading')).toHaveCount(1);
      await select(page, 'group-by').selectOption('doctor');
      await expect(byId(page, 'column-heading')).toHaveCount(0);

      // Open Tuesday.
      await page
        .locator(`[data-date="${TUESDAY}"]`)
        .locator('[data-testid="week-cell"][data-id="sara"]')
        .getByTestId('week-cell-day')
        .click();
      await expect(byId(page, 'day-view')).toBeVisible();
      const sara = page.locator('[data-testid="day-column"][data-id="sara"]');
      await expect(sara.getByTestId('appointment')).toHaveCount(2);
      await expect(sara.getByTestId('rebooking-badge')).toHaveCount(0);
      // Hany's and tamer's, from before.
      const count = (n: number) => t.schedule.rebooking.count.replace('{{count}}', String(n));
      await expect(byId(page, 'rebooking-list')).toHaveText(count(2));

      // Mark sara absent.
      const header = page.locator('[data-testid="doctor-header"][data-id="sara"]');
      await header.getByTestId('doctor-menu').click();
      await byId(page, 'mark-absence').click();
      await expect(byId(page, 'confirm-message')).toContainText(DOCTORS[lang].sara);
      await byId(page, 'confirm-ok').click();

      // Her appointments need rebooking.
      await expect(sara.getByTestId('rebooking-badge')).toHaveCount(2);
      await expect(sara.getByTestId('rebooking-badge').first()).toHaveText(
        t.schedule.rebooking.badge,
      );
      await expect(byId(page, 'rebooking-list')).toHaveText(count(4));
      await byId(page, 'rebooking-list').click();
      await expect(byId(page, 'rebooking-item')).toHaveCount(4);
    });

    test('refreshes by itself; a failure keeps the data and says how old it is', async ({
      page,
    }) => {
      await open(page, '/scheduling/schedule', lang);
      await expect(byId(page, 'week-view')).toBeVisible();
      const updated = byId(page, 'last-updated');
      await expect(updated).toBeEmpty();
      const cell = byId(page, 'week-cell-day').nth(8);
      await cell.focus();
      const grid = byId(page, 'schedule-grid');
      const scroll = () => grid.evaluate((element) => [element.scrollLeft, element.scrollTop]);
      const before = await scroll();

      await page.evaluate("fakeScheduler.failNext('server')");
      await page.clock.runFor(31_000);
      await expect(updated).toHaveText(t.schedule.lastUpdated.replace('{{time}}', '11:00'));
      await expect(byId(page, 'week-view')).toBeVisible();
      await expect(byId(page, 'toast')).toHaveCount(0);
      await expect(cell).toBeFocused();
      expect(await scroll()).toEqual(before);

      await page.clock.runFor(31_000);
      await expect(updated).toBeEmpty();
    });

    test('axe: configuration', async ({ page }) => {
      await open(page, '/scheduling/configuration', lang, { centers: [CENTER, EMPTY] });
      await expect(byId(page, 'choose-center')).toBeVisible();
      await audit(page, 'no center');

      await select(page, 'center-picker').selectOption(CENTER.id);
      await select(page, 'doctor-picker').selectOption('sara');
      await expect(page.locator('clg-doctor-hours-card').getByTestId('day')).toHaveCount(7);
      await audit(page, 'center and doctor');

      const center = page.locator('clg-center-settings-card');
      await center.getByTestId('to').first().locator('input').fill('08:00');
      await center.getByTestId('save').click();
      await expect(center.getByTestId('time-error').first()).toBeVisible();
      await audit(page, 'errors');

      await byId(page, 'add-closed-date').click();
      await expect(byId(page, 'dialog-close')).toBeVisible();
      await audit(page, 'closed date dialog');
      await page.keyboard.press('Escape');
      expect.soft(await focusedId(page)).toBe('add-closed-date');

      await byId(page, 'remove-closed-date').first().click();
      await expect(byId(page, 'confirm-ok')).toBeVisible();
      await audit(page, 'confirm dialog');
      await byId(page, 'confirm-cancel').click();
      expect.soft(await focusedId(page)).toBe('remove-closed-date');

      await select(page, 'center-picker').selectOption(EMPTY.id);
      await byId(page, 'confirm-ok').click();
      await expect(byId(page, 'hours-not-set')).toBeVisible();
      await audit(page, 'hours not set');
    });

    test('axe: schedule', async ({ page }) => {
      await open(page, '/scheduling/schedule', lang, { centers: [CENTER, EMPTY] });
      await expect(byId(page, 'choose-center')).toBeVisible();
      await audit(page, 'no center');
      await select(page, 'center-picker').selectOption(CENTER.id);
      const show = async (view: string) => {
        await byId(page, 'view').locator(`input[value="${view}"]`).check();
        await expect(byId(page, `${view}-view`)).toBeVisible();
      };
      await show('week');
      await audit(page, 'week');
      await select(page, 'group-by').selectOption('doctor');
      await show('month');
      await audit(page, 'month');
      await show('day');
      await byId(page, 'next').click();
      await expect(byId(page, 'rebooking-badge').first()).toBeVisible();
      await audit(page, 'day by doctor');
      await select(page, 'group-by').selectOption('specialty');
      await audit(page, 'day by specialty');

      await byId(page, 'doctor-filter-button').click();
      await audit(page, 'doctor list');
      await page.keyboard.press('Escape');
      await byId(page, 'doctor-menu').first().click();
      // A menu is in the CDK overlay, by its nature outside the landmarks.
      await audit(page, 'doctor menu', ['region']);
      await page.keyboard.press('Escape');
      await byId(page, 'rebooking-list').click();
      await audit(page, 'rebooking dialog');
      await page.keyboard.press('Escape');
      expect.soft(await focusedId(page)).toBe('rebooking-list');
      await byId(page, 'find-appointment').click();
      await page.getByRole('dialog').locator('input').first().fill('0190');
      await page.keyboard.press('Enter');
      await page.clock.runFor(1000);
      await audit(page, 'find dialog');
      await page.keyboard.press('Escape');
      expect.soft(await focusedId(page)).toBe('find-appointment');

      await page.evaluate("fakeScheduler.failNext('server')");
      await page.clock.runFor(31_000);
      await expect(byId(page, 'last-updated')).not.toBeEmpty();
      await audit(page, 'last updated');

      await select(page, 'center-picker').selectOption(EMPTY.id);
      await expect(byId(page, 'center-without-hours')).toBeVisible();
      await audit(page, 'center without hours');
      await byId(page, 'open-configuration').click();
      await expect(page).toHaveURL(/\/scheduling\/configuration$/);
    });

    test('keyboard: order of the schedule page, and marking absent', async ({ page }) => {
      await open(page, '/scheduling/schedule', lang);
      await expect(byId(page, 'week-view')).toBeVisible();
      await byId(page, 'rebooking-list').focus();
      const order: (string | null | undefined)[] = [];
      for (let i = 0; i < 14; i++) {
        order.push(await focusedId(page));
        await page.keyboard.press('Tab');
      }
      expect(order).toEqual([
        'rebooking-list',
        'add-appointment',
        'previous',
        'today',
        'next',
        'date-picker',
        'find-appointment',
        'walk-in',
        'view',
        'center-picker',
        'doctor-filter-button',
        'group-by',
        'schedule-grid',
        'week-cell-day',
      ]);

      const cell = page
        .locator(`[data-date="${TUESDAY}"]`)
        .locator('[data-testid="week-cell"][data-id="sara"]')
        .getByTestId('week-cell-day');
      await cell.focus();
      await page.keyboard.press('Enter');
      await expect(byId(page, 'day-view')).toBeVisible();
      await expect(byId(page, 'schedule-grid')).toBeFocused();
      await page.keyboard.press('Tab');
      const menu = page
        .locator('[data-testid="doctor-header"][data-id="sara"]')
        .getByTestId('doctor-menu');
      await expect(menu).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(byId(page, 'mark-absence')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(byId(page, 'confirm-ok')).toBeVisible();
      // The focus is inside the dialog.
      await expect(byId(page, 'dialog-close')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(byId(page, 'confirm-ok')).toHaveCount(0);
      await expect.soft(menu).toBeFocused();
      await menu.press('Enter');
      await page.keyboard.press('Enter');
      await byId(page, 'confirm-ok').press('Enter');
      await expect(byId(page, 'rebooking-badge')).toHaveCount(2);
      await expect.soft(menu).toBeFocused();
    });

    test('200% zoom', async ({ page }) => {
      // 1280 × 720 at 200%.
      await page.setViewportSize({ width: 640, height: 360 });
      await open(page, '/scheduling/schedule', lang);
      for (const view of ['week', 'month', 'day']) {
        await byId(page, 'view').locator(`input[value="${view}"]`).check();
        await expect(byId(page, `${view}-view`)).toBeVisible();
        await expectNoSidewaysScroll(page);
      }
      await audit(page, 'day at 200%');
      await page.goto('/scheduling/configuration');
      await select(page, 'doctor-picker').selectOption('sara');
      await expect(page.locator('clg-doctor-hours-card').getByTestId('day')).toHaveCount(7);
      await expectNoSidewaysScroll(page);
      await audit(page, 'configuration at 200%');
    });
  });
}

test('the specialty colors have at least 4.5:1 on their soft fill', async ({ page }) => {
  await open(page, '/scheduling/schedule', 'en');
  const ratios = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    const luminance = (name: string) => {
      const hex = style.getPropertyValue(name).trim();
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return Array.from({ length: 8 }, (_, i) => {
      const text = luminance(`--color-specialty-${i + 1}`);
      const fill = luminance(`--color-specialty-${i + 1}-soft`);
      return (fill + 0.05) / (text + 0.05);
    });
  });
  for (const ratio of ratios) {
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  }
});
