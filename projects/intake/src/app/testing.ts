import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { SHARED_TRANSLATIONS } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';

import ar from '../../public/assets/i18n/ar.json';
import en from '../../public/assets/i18n/en.json';
import { AltchaChallenge } from './check-in/pow';

/** Transloco with the shared and this app's real texts, Arabic first. */
export function translocoTesting() {
  return TranslocoTestingModule.forRoot({
    langs: {
      ar: { ...SHARED_TRANSLATIONS.ar, ...ar },
      en: { ...SHARED_TRANSLATIONS.en, ...en },
    },
    translocoConfig: {
      availableLangs: ['ar', 'en'],
      defaultLang: 'ar',
      reRenderOnLangChange: true,
    },
    preloadLangs: true,
  });
}

export async function waitFor(condition: () => boolean, timeoutMs = 3000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > end) {
      throw new Error('waitFor: timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** The next request to `url`, once the code under test has sent it. */
export async function nextRequest(
  backend: HttpTestingController,
  method: string,
  url: string,
): Promise<TestRequest> {
  let found: TestRequest[] = [];
  await waitFor(() => {
    found = backend.match((r) => r.method === method && r.url === url);
    return found.length > 0;
  });
  return found[0];
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A small ALTCHA challenge whose secret is `secret`. */
export async function challengeFor(secret: number, maxnumber = 2000): Promise<AltchaChallenge> {
  const salt = `0a1b2c3d?expires=${Math.floor(Date.now() / 1000) + 300}`;
  return {
    algorithm: 'SHA-256',
    challenge: await sha256Hex(salt + secret),
    maxnumber,
    salt,
    signature: 'f'.repeat(64),
  };
}

/** A valid adult National ID: born 1990-05-15, male. */
export const ADULT_NID = '29005150100191';
/** A valid minor National ID: born 2015-03-10, female. */
export const MINOR_NID = '31503100100222';
/** A fixed "today" for the rules. */
export const TODAY = '2026-12-12';
