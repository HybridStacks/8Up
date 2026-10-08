import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  randomUUID,
} from 'node:crypto';

/**
 * scrypt with a per-password random salt. Format: scrypt$N$r$p$salt$hash
 * All params are stored so the cost can be raised later without invalidating
 * existing hashes.
 */
const N = 16384;
const r = 8;
const p = 1;
const KEY_LEN = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password.normalize('NFKC'), salt, KEY_LEN, { N, r, p });
  return ['scrypt', N, r, p, salt.toString('base64'), hash.toString('base64')].join('$');
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const parts = stored.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

    const n = Number(parts[1]);
    const rr = Number(parts[2]);
    const pp = Number(parts[3]);
    const salt = Buffer.from(parts[4]!, 'base64');
    const expected = Buffer.from(parts[5]!, 'base64');

    const actual = scryptSync(password.normalize('NFKC'), salt, expected.length, {
      N: n,
      r: rr,
      p: pp,
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function newSessionId(): string {
  return `${randomUUID()}${randomBytes(16).toString('hex')}`;
}

/** URL-safe opaque token for job links — must not be guessable. */
export function newPublicId(): string {
  return randomBytes(16).toString('base64url');
}
