import type { APIRoute } from 'astro';
import { db } from '../../server/db';
import { backendReady } from '../../server/env';

/** Pictures uploaded in the admin panel. A file never changes under its name, so it is kept for a year. */
export const GET: APIRoute = async ({ params }) => {
  const m = /^([a-zA-Z0-9]{1,40})-(\d{2,4})\.webp$/.exec(params.file ?? '');
  const [f] = m && backendReady() ? await db()`select data from media_files where media_id = ${m[1]} and width = ${Number(m[2])}` : [];
  if (!f) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(f.data, { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable', 'x-content-type-options': 'nosniff' } });
};
