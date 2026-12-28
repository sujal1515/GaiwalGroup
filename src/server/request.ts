import { db } from './db';
import { keyed } from './crypto';
import { env } from './env';

/** The visitor's address. On Vercel the platform sets x-real-ip itself; elsewhere trust only the socket. */
export const clientIp = (ctx: { request: Request; clientAddress: string }) =>
  (env('VERCEL') && ctx.request.headers.get('x-real-ip')) || ctx.clientAddress;

/** Counts an attempt. False once `max` are used up in the window. Addresses are stored only as a keyed hash. */
export const allow = async (what: string, who: string, max: number, minutes: number) => {
  const [r] = await db()`
    insert into rate_limits as l (key, n, resets_at) values (${keyed('rate', `${what}:${who}`)}, 1, now() + ${minutes} * interval '1 minute')
    on conflict (key) do update set
      n = case when l.resets_at < now() then 1 else l.n + 1 end,
      resets_at = case when l.resets_at < now() then excluded.resets_at else l.resets_at end
    returning n`;
  return r.n <= max;
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Browsers send Origin with every write; one from another site is refused. */
export const sameOrigin = (request: Request) => {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  try { return !!origin && new URL(origin).host === host; } catch { return false; }
};

/** Where links in emails point. */
export const publicUrl = (request?: Request) => {
  const set = env('PUBLIC_URL');
  if (set) return set.replace(/\/$/, '');
  const prod = env('VERCEL_PROJECT_PRODUCTION_URL');
  if (prod) return `https://${prod}`;
  return request ? new URL(request.url).origin : 'http://localhost:4321';
};
