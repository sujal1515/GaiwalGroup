import type { APIRoute } from 'astro';
import { isBot, record } from '../../server/analytics';
import { COOKIE } from '../../server/auth';
import { backendReady } from '../../server/env';
import { allow, clientIp, sameOrigin } from '../../server/request';

const none = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
export const POST: APIRoute = async (ctx) => {
  const { request, cookies } = ctx;
  const ua = request.headers.get('user-agent') ?? '';
  // not counted: robots, the team itself, and visitors whose browser asks not to be tracked
  if (!backendReady() || !sameOrigin(request) || isBot(ua) || cookies.has(COOKIE) || request.headers.get('sec-gpc') === '1' || request.headers.get('dnt') === '1') return none();
  try {
    const raw = await request.text();
    const ip = clientIp(ctx);
    if (raw.length > 2000 || !(await allow('hit', ip, 600, 60))) return none();
    const b = JSON.parse(raw);
    if (b && typeof b === 'object') await record(b, { ip, ua, country: request.headers.get('x-vercel-ip-country') });
  } catch (e) { if (!(e instanceof SyntaxError)) console.error('analytics', e); }
  return none();
};
