// Time-based one-time codes (RFC 6238), as read by any authenticator app.
import { createHmac, randomBytes } from 'node:crypto';

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => [...randomBytes(32)].map((b) => A[b & 31]).join('');
const bytes = (s: string) => {
  let bits = '';
  for (const c of s) bits += A.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
};
export const codeAt = (secret: string, window: number) => {
  const t = Buffer.alloc(8);
  t.writeBigUInt64BE(BigInt(window));
  const h = createHmac('sha1', bytes(secret)).update(t).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
};
/** The 30-second window the code belongs to, or null. Allows one window either side for clock drift. */
export const matchWindow = (secret: string, code: string, after = 0, now = Date.now()) => {
  const w = Math.floor(now / 30000);
  return [w, w - 1, w + 1].find((x) => x > after && codeAt(secret, x) === code) ?? null;
};
export const otpUri = (secret: string, email: string) =>
  `otpauth://totp/${encodeURIComponent(`Gaiwal Group:${email}`)}?secret=${secret}&issuer=${encodeURIComponent('Gaiwal Group')}`;
