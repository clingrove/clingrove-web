import { sha256 } from './sha256';

/**
 * Self-hosted, invisible proof-of-work CAPTCHA (LLD-PAT-02 §4.2, PAT-D17), ALTCHA format: the
 * server sends `challenge = SHA-256(salt + secret)` with the secret in [0, maxnumber]; the browser
 * finds the secret and returns it with the signed challenge. No third party is contacted.
 */
export interface AltchaChallenge {
  algorithm: string;
  challenge: string;
  maxnumber: number;
  salt: string;
  signature: string;
}

/** Hashes per batch: enough to keep the work fast, small enough to keep the page responsive. */
const BATCH = 500;

const utf8 = new TextEncoder();

/**
 * `crypto.subtle` only exists in a secure context (HTTPS or localhost): on a plain-HTTP address,
 * such as a phone on `http://<laptop-ip>:4202`, the plain TypeScript SHA-256 does the work.
 */
function subtleCrypto(): SubtleCrypto | undefined {
  return globalThis.crypto?.subtle;
}

async function sha256Hex(text: string, subtle: SubtleCrypto | undefined): Promise<string> {
  const bytes = utf8.encode(text);
  const digest = subtle ? new Uint8Array(await subtle.digest('SHA-256', bytes)) : sha256(bytes);
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Lets the browser paint between batches: the fallback hashes synchronously. */
const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** The secret number of a challenge, or null when it is not in [0, maxnumber] or not SHA-256. */
export async function solveChallenge(
  challenge: AltchaChallenge,
  isCancelled: () => boolean = () => false,
): Promise<number | null> {
  if (challenge.algorithm !== 'SHA-256' || !(challenge.maxnumber >= 0)) {
    return null;
  }
  const target = challenge.challenge.toLowerCase();
  const subtle = subtleCrypto();
  for (let start = 0; start <= challenge.maxnumber; start += BATCH) {
    if (isCancelled()) {
      return null;
    }
    const end = Math.min(start + BATCH - 1, challenge.maxnumber);
    const numbers = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    if (!subtle && start > 0) {
      await nextTask();
    }
    const hashes = await Promise.all(numbers.map((n) => sha256Hex(challenge.salt + n, subtle)));
    const found = hashes.indexOf(target);
    if (found >= 0) {
      return numbers[found];
    }
  }
  return null;
}

/** The `captchaSolution` the server takes: base64 of the ALTCHA payload JSON. */
export function solutionPayload(challenge: AltchaChallenge, number: number): string {
  return btoa(
    JSON.stringify({
      algorithm: challenge.algorithm,
      challenge: challenge.challenge,
      number,
      salt: challenge.salt,
      signature: challenge.signature,
    }),
  );
}
