import { challengeFor } from '../testing';
import { solutionPayload, solveChallenge } from './pow';

describe('proof-of-work CAPTCHA', () => {
  it('finds the secret number of an ALTCHA challenge', async () => {
    const challenge = await challengeFor(1234);
    expect(await solveChallenge(challenge)).toBe(1234);
  });

  it('solves it without crypto.subtle (plain HTTP on a phone)', async () => {
    const challenge = await challengeFor(1234);
    spyOnProperty(Crypto.prototype, 'subtle', 'get').and.returnValue(undefined as never);
    expect(globalThis.crypto.subtle).toBeUndefined();
    expect(await solveChallenge(challenge)).toBe(1234);
  });

  it('gives up outside maxnumber, on another algorithm or when cancelled', async () => {
    const challenge = await challengeFor(1500, 1000);
    expect(await solveChallenge(challenge)).toBeNull();
    expect(await solveChallenge({ ...challenge, algorithm: 'SHA-1' })).toBeNull();
    expect(await solveChallenge(await challengeFor(10), () => true)).toBeNull();
  });

  it('sends the server the base64 ALTCHA payload', async () => {
    const challenge = await challengeFor(7);
    const decoded = JSON.parse(atob(solutionPayload(challenge, 7)));
    expect(decoded).toEqual({
      algorithm: 'SHA-256',
      challenge: challenge.challenge,
      number: 7,
      salt: challenge.salt,
      signature: challenge.signature,
    });
  });
});
