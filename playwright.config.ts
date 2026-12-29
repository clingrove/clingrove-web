import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against a stubbed backend (page.route): no gateway, Keycloak or services
 * needed. Run with `npm run e2e`. The clinic app on 4300, the check-in app (intake) on 4301.
 */
const CLINIC_PORT = 4300;
const INTAKE_PORT = 4301;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    trace: 'retain-on-failure',
  },
  projects: [
    {
      // The scan page is used on the receptionist's phone.
      name: 'phone',
      testIgnore: /(intake|register-child|scheduler)\.spec\.ts/,
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${CLINIC_PORT}` },
    },
    {
      // Register patient and the scheduling pages are used at the desk, on a desktop screen.
      name: 'desktop',
      testMatch: /(register-child|scheduler)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${CLINIC_PORT}` },
    },
    {
      // Self check-in runs on the patient's phone (LLD-PAT-02 §5).
      name: 'intake-phone',
      testMatch: /intake\.spec\.ts/,
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${INTAKE_PORT}` },
    },
  ],
  webServer: [
    {
      command: `npx ng serve clinic --port ${CLINIC_PORT}`,
      url: `http://localhost:${CLINIC_PORT}`,
      reuseExistingServer: !process.env['CI'],
      timeout: 180_000,
    },
    {
      // The tests stub /api in the browser, so the dev proxy is never reached.
      command: `npx ng serve intake --port ${INTAKE_PORT}`,
      url: `http://localhost:${INTAKE_PORT}`,
      reuseExistingServer: !process.env['CI'],
      timeout: 180_000,
    },
  ],
});
