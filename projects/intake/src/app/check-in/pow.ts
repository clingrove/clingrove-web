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

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The secret number of a challenge, or null when it is not in [0, maxnumber] or not SHA-256. */
export async function solveChallenge(
  challenge: AltchaChallenge,
  isCancelled: () => boolean = () => false,
): Promise<number | null> {
  if (challenge.algorithm !== 'SHA-256' || !(challenge.maxnumber >= 0)) {
    return null;
  }
  const target = challenge.challenge.toLowerCase();
  for (let start = 0; start <= challenge.maxnumber; start += BATCH) {
    if (isCancelled()) {
      return null;
    }
    const end = Math.min(start + BATCH - 1, challenge.maxnumber);
    const numbers = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    const hashes = await Promise.all(numbers.map((n) => sha256Hex(challenge.salt + n)));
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
