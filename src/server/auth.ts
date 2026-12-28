import type { AstroCookies } from 'astro';
import { db } from './db';
import { checkPassword, hashPassword, open, randomToken, sha256 } from './crypto';
import { matchWindow } from './totp';

export type Role = 'admin' | 'editor' | 'writer' | 'enquiries';
export type Area = 'enquiries' | 'content' | 'publish' | 'analytics' | 'manage';
export const roles: Record<Role, { label: string; can: Area[]; about: string }> = {
  admin: { label: 'Admin', can: ['enquiries', 'content', 'publish', 'analytics', 'manage'], about: 'Everything, including people and settings' },
  editor: { label: 'Editor', can: ['content', 'publish', 'analytics'], about: 'Site content, media and analytics' },
  writer: { label: 'Writer', can: ['content'], about: 'Writes drafts and adds media. An editor or admin publishes them' },
  enquiries: { label: 'Enquiries', can: ['enquiries', 'analytics'], about: 'Enquiries, CVs and analytics' },
};
export interface User { id: string; email: string; name: string; role: Role; totpOn: boolean; mfa: boolean; session: string }
export const can = (u: User, a: Area) => roles[u.role].can.includes(a);

export const COOKIE = 'gg_admin';
const HOURS = 24 * 7, IDLE = 24; // signed out after a week, or a day without use

export const currentUser = async (cookies: AstroCookies): Promise<User | null> => {
  const t = cookies.get(COOKIE)?.value;
  if (!t) return null;
  const id = sha256(t);
  const [r] = await db()`
    select s.mfa, s.seen_at, u.id, u.email, u.name, u.role, u.totp_on from sessions s join users u on u.id = s.user_id
    where s.id = ${id} and s.expires_at > now() and s.seen_at > now() - ${IDLE} * interval '1 hour' and not u.disabled`;
  if (!r) return null;
  if (Date.now() - r.seen_at.getTime() > 5 * 60_000) await db()`update sessions set seen_at = now() where id = ${id}`;
  return { id: r.id, email: r.email, name: r.name, role: r.role, totpOn: r.totp_on, mfa: r.mfa, session: id };
};

export const startSession = async (cookies: AstroCookies, request: Request, userId: string, mfa: boolean) => {
  const t = randomToken();
  await db()`insert into sessions (id, user_id, mfa, agent, expires_at) values (${sha256(t)}, ${userId}, ${mfa}, ${request.headers.get('user-agent')?.slice(0, 200) ?? null}, now() + ${mfa ? HOURS : 1} * interval '1 hour')`;
  const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  // no secure flag only on plain http, which is local development
  cookies.set(COOKIE, t, { path: '/', httpOnly: true, sameSite: 'lax', secure, maxAge: HOURS * 3600 });
};
export const endSession = async (cookies: AstroCookies) => {
  const t = cookies.get(COOKIE)?.value;
  if (t) await db()`delete from sessions where id = ${sha256(t)}`;
  cookies.delete(COOKIE, { path: '/' });
};

export const passwordProblem = (pw: string, email = '') =>
  pw.length < 12 ? 'Use at least 12 characters.'
  : pw.length > 200 ? 'Use at most 200 characters.'
  : new Set(pw).size < 5 || (email && pw.toLowerCase().includes(email.split('@')[0].toLowerCase()) && pw.length < 16) ? 'Choose something harder to guess.' : '';

export const verifyLogin = async (email: string, pw: string) => {
  const [u] = await db()`select id, pass_hash, disabled from users where email = ${email.toLowerCase().trim()}`;
  const ok = await checkPassword(pw, u?.pass_hash);
  return ok && !u.disabled ? (u.id as string) : null;
};

/** Checks a six-digit code or a recovery code. Each works once. */
export const verifyCode = async (userId: string, input: string) => {
  const code = input.replace(/[\s-]/g, '').toLowerCase();
  const sql = db();
  const [u] = await sql`select totp_secret, totp_last from users where id = ${userId}`;
  if (!u?.totp_secret) return false;
  if (/^\d{6}$/.test(code)) {
    const w = matchWindow(open(u.totp_secret), code, Number(u.totp_last));
    if (!w) return false;
    return (await sql`update users set totp_last = ${w} where id = ${userId} and totp_last < ${w} returning id`).length === 1;
  }
  const h = sha256(code);
  return (await sql`update users set recovery = array_remove(recovery, ${h}) where id = ${userId} and ${h} = any(recovery) returning id`).length === 1;
};

export const newRecoveryCodes = () => {
  const codes = Array.from({ length: 8 }, () => randomToken().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12).padEnd(12, 'x'));
  return { codes: codes.map((c) => c.match(/.{4}/g)!.join('-')), hashes: codes.map(sha256) };
};

/** A one-time link to set a password. A new one replaces any earlier link. */
export const makeLink = async (userId: string, hours: number) => {
  const t = randomToken();
  await db().begin(async (sql) => {
    await sql`delete from tokens where user_id = ${userId}`;
    await sql`insert into tokens (id, user_id, expires_at) values (${sha256(t)}, ${userId}, now() + ${hours} * interval '1 hour')`;
  });
  return `/admin/password?token=${t}`;
};
export const linkOwner = async (token: string) => {
  const [r] = await db()`select u.id, u.email, u.name from tokens t join users u on u.id = t.user_id where t.id = ${sha256(token)} and t.expires_at > now() and not u.disabled`;
  return r as { id: string; email: string; name: string } | undefined;
};
/** Uses up the link, sets the password and signs the account out everywhere. */
export const usePasswordLink = async (token: string, pw: string) => {
  const hash = await hashPassword(pw);
  return db().begin(async (sql) => {
    const [t] = await sql`delete from tokens where id = ${sha256(token)} and expires_at > now() returning user_id`;
    if (!t) return null;
    await sql`update users set pass_hash = ${hash} where id = ${t.user_id}`;
    await sql`delete from sessions where user_id = ${t.user_id}`;
    return t.user_id as string;
  });
};

export const audit = (who: { id: string; name: string } | null, action: string, target = '') =>
  db()`insert into audit (user_id, who, action, target) values (${who?.id ?? null}, ${who?.name ?? 'System'}, ${action}, ${target})`;
