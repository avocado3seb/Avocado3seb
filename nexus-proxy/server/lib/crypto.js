// Kryptografische Helfer: Passwort-Hashing (scrypt), Token, CSRF-Token.
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const N = 2 ** 15;
const R = 8;
const P = 1;
const KEYLEN = 64;
const MAXMEM = 128 * N * R * 2;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const salt = Buffer.from(saltB64, 'base64url');
  const expected = Buffer.from(hashB64, 'base64url');
  const nn = Number(n);
  const rr = Number(r);
  const pp = Number(p);
  if (!Number.isInteger(nn) || nn > 2 ** 20 || rr > 32 || pp > 8) return false;
  const key = await scrypt(password.normalize('NFKC'), salt, expected.length, { N: nn, r: rr, p: pp, maxmem: 128 * nn * rr * 2 });
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}

/** Verifiziert gegen einen Dummy-Hash, damit Login-Zeiten nicht verraten, ob ein Benutzer existiert. */
let dummyHashPromise;
export function dummyVerify(password) {
  dummyHashPromise ||= hashPassword('nexus-dummy-password');
  return dummyHashPromise.then((h) => verifyPassword(password, h));
}

export const newToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
export const sha256Hex = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function csrfTokenFor(secret, sessionId) {
  return crypto.createHmac('sha256', secret).update('csrf:' + sessionId).digest('base64url');
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
