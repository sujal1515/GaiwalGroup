import { defineMiddleware } from 'astro:middleware';
import { mediaUrl } from './cms/media';
import { can, currentUser, type Area } from './server/auth';
import { CACHE_TAG, loadContent } from './server/content';
import { backendReady, env } from './server/env';
import { json, sameOrigin } from './server/request';

const OPEN = ['/admin/login', '/admin/password', '/admin/forgot', '/admin/setup'];
const AREAS: [string, Area][] = [
  ['/admin/enquiries', 'enquiries'], ['/admin/emails', 'enquiries'], ['/api/admin/cv', 'enquiries'],
  ['/admin/content', 'content'], ['/admin/media', 'content'], ['/api/admin/content', 'content'], ['/api/admin/media', 'content'], ['/api/admin/backup', 'publish'],
  ['/admin/analytics', 'analytics'], ['/admin/users', 'manage'], ['/admin/settings', 'manage'], ['/admin/activity', 'manage'],
];
const down = () => new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Back in a moment</title><body style="font:18px/1.6 system-ui;max-width:32em;margin:20vh auto;padding:0 20px;color:#1b2346"><h1 style="font-size:28px">We will be back in a moment</h1><p>The site cannot be shown just now. Please try again in a minute.</p>`, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '60' } });
// addresses that browsers and other sites ask for by name
const FIXED: Record<string, 'icon' | 'touchIcon' | 'shareImage'> = { '/favicon.svg': 'icon', '/favicon.ico': 'icon', '/apple-touch-icon.png': 'touchIcon', '/og-image.jpg': 'shareImage' };
const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

export const onRequest = defineMiddleware(async (ctx, next) => {
  const path = ctx.url.pathname.replace(/\/+$/, '') || '/';
  const api = under(path, '/api');
  const admin = under(path, '/admin') || under(path, '/api/admin');

  if (admin) {
    if (!['GET', 'HEAD'].includes(ctx.request.method) && !sameOrigin(ctx.request)) return json({ error: 'Refused: this request came from another site.' }, 403);
    if (!backendReady()) return new Response('The admin panel is not set up yet: DATABASE_URL and APP_SECRET are missing. See README.md.', { status: 503 });
    if (!OPEN.includes(path)) {
      const user = await currentUser(ctx.cookies);
      const full = user?.mfa;
      if (!user || (!full && path !== '/admin/verify' && path !== '/admin/logout')) {
        return api ? json({ error: 'Please sign in again.' }, 401) : ctx.redirect(user ? '/admin/verify' : `/admin/login?next=${encodeURIComponent(path)}`);
      }
      const area = AREAS.find(([base]) => under(path, base))?.[1];
      if (area && !can(user, area)) return api ? json({ error: 'Your account cannot do this.' }, 403) : new Response('Your account cannot open this page. Ask an admin for access.', { status: 403 });
      ctx.locals.user = user;
    }
    if (!api) {
      const c = await loadContent();
      if (!c) return down();
      ctx.locals.content = c.content;
    }
    const res = await next();
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Robots-Tag', 'noindex');
    res.headers.set('X-Frame-Options', 'DENY');
    res.headers.set('X-Content-Type-Options', 'nosniff');
    res.headers.set('Referrer-Policy', 'same-origin');
    res.headers.set('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
    return res;
  }
  if (api || under(path, '/media')) return next();

  // a public page. ?preview shows drafts, to signed-in editors only, and is never cached
  const asked = ctx.url.searchParams.has('preview');
  const user = asked && backendReady() ? await currentUser(ctx.cookies).catch(() => null) : null;
  const loaded = await loadContent(!!user?.mfa && can(user, 'content'));
  if (!loaded) return down();
  const { content, fresh } = loaded;
  ctx.locals.content = content;
  const moved = Object.hasOwn(FIXED, path) ? { to: mediaUrl(content.media[content.brand[FIXED[path]]], 1200), permanent: false }
    : content.redirects.redirects.find((r) => (r.from.replace(/\/+$/, '') || '/').toLowerCase() === path.toLowerCase());
  if (moved && !content.preview) return new Response(null, { status: moved.permanent ? 301 : 302, headers: { location: moved.to, 'cache-control': 'public, max-age=300' } });
  const res = await next();
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('X-Frame-Options', 'SAMEORIGIN');
  if (asked || !fresh || !['GET', 'HEAD'].includes(ctx.request.method) || (res.status !== 200 && res.status !== 404)) res.headers.set('Cache-Control', 'private, no-store');
  else {
    // ten seconds in the browser: long enough to use a page fetched on hover (scripts/main.ts)
    res.headers.set('Cache-Control', 'public, max-age=10, must-revalidate');
    if (env('VERCEL')) {
      // kept at the edge; publishing in the admin panel clears it by tag
      res.headers.set('Vercel-CDN-Cache-Control', 'max-age=300, stale-while-revalidate=86400');
      res.headers.set('Vercel-Cache-Tag', CACHE_TAG);
    }
  }
  return res;
});
