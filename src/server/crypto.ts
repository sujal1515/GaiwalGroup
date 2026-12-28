import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { env } from './env';

const secret = () => {
  const s = env('APP_SECRET');
  if (!s || s.length < 32) throw new Error('APP_SECRET must be at least 32 characters');
  return s;
};

export const randomToken = () => randomBytes(32).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
/** A keyed hash; `use` keeps one purpose's values from being matched against another's. */
export const keyed = (use: string, s: string) => createHmac('sha256', secret()).update(`${use}\0${s}`).digest('hex');
export const same = (a: string, b: string) => {
  const x = createHash('sha256').update(a).digest(), y = createHash('sha256').update(b).digest();
  return timingSafeEqual(x, y);
};

const N = 2 ** 15, OPTS = { N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const derive = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) => scrypt(pw.normalize('NFKC'), salt, 32, OPTS, (e, k) => (e ? no(e) : ok(k))));
export const hashPassword = async (pw: string) => {
  const salt = randomBytes(16);
  return `s1$${salt.toString('base64')}$${(await derive(pw, salt)).toString('base64')}`;
};
const DUMMY = `s1$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(32).toString('base64')}`;
/** With no stored hash it still does the work, so a wrong email takes as long as a wrong password. */
export const checkPassword = async (pw: string, stored: string | null | undefined) => {
  const [, salt, hash] = (stored ?? DUMMY).split('$');
  const ok = timingSafeEqual(await derive(pw, Buffer.from(salt, 'base64')), Buffer.from(hash, 'base64'));
  return ok && !!stored;
};

const boxKey = () => createHash('sha256').update(`box\0${secret()}`).digest();
export const seal = (s: string) => {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', boxKey(), iv);
  const body = Buffer.concat([c.update(s, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
};
export const open = (s: string) => {
  const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', boxKey(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
};
