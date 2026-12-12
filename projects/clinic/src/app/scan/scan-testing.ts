import { HttpTestingController, TestRequest } from '@angular/common/http/testing';

import { IdCardFields, ScanField } from './scan-api';

/** Test data and helpers shared by the scan specs. */

export const SESSION_ID = '0b8f6b2e-3c1a-4d55-9a3e-6f1d2c3b4a59';
export const ORG_ID = '7c2a1f0e-5b4d-4e3c-8a2b-1d0e9f8c7b6a';
export const PAIRING_TOKEN = `${SESSION_ID}.${ORG_ID}.${'A'.repeat(43)}`;
export const PAIRING_URL = `http://app.localhost:8080/scan/${PAIRING_TOKEN}`;

/** A 1×1 PNG. */
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export function pngFile(name: string): File {
  const bytes = Uint8Array.from(atob(PNG_BASE64), (c) => c.charCodeAt(0));
  return new File([bytes], name, { type: 'image/png' });
}

function field(value: string | null, confidence = 0.95): ScanField {
  return { value, confidence };
}

/** Fields of an adult card (male, born 1990-01-15, Cairo), all read with high confidence. */
export function scanFields(overrides: Partial<IdCardFields> = {}): IdCardFields {
  return {
    nameAr: field('محمد أحمد علي'),
    nationalId: field('29001150101234'),
    address: field('١٢ شارع التحرير، الدقي'),
    occupation: field('مهندس'),
    maritalStatus: field('متزوج'),
    cardExpiry: field('2030-01-31'),
    ...overrides,
  };
}

export function lowField(value: string | null, confidence = 0.6): ScanField {
  return field(value, confidence);
}

/** Resolves when `condition` holds, checking every few ms (timers, promises). */
export async function waitFor(condition: () => boolean, timeoutMs = 2000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > end) {
      throw new Error('waitFor: timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** The next request to `url` (waits for polling timers). */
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
