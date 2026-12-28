import type { APIRoute } from 'astro';
import { db } from '../../server/db';
import { backendReady } from '../../server/env';
import { MIME, PART } from '../../server/media';

const YEAR = 'public, max-age=31536000, s-maxage=31536000, immutable';
const gone = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });

/** Files added to the library since the last build; the rest are plain files at the same addresses (scripts/media.mjs). A file never changes under its address. */
export const GET: APIRoute = async ({ params, request }) => {
  const m = /^([\w-]{1,60})-r(\d{1,6})(?:-(\d{2,4}))?\.(\w{2,4})$/.exec(params.file ?? '');
  if (!m || !backendReady()) return gone();
  const sql = db(), [, id, rev, width, ext] = m, type = MIME[ext];
  if (!type) return gone();
  const head = { 'content-type': type, 'cache-control': YEAR, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" };
  if (width) {
    const [f] = await sql`select f.data from media_files f join media m on m.id = f.media_id where m.id = ${id} and m.rev = ${rev} and f.width = ${width} and m.kind = 'image'`;
    return f && ext === 'webp' ? new Response(f.data, { headers: head }) : gone();
  }
  const [f] = await sql`select bytes from media where id = ${id} and rev = ${rev} and ext = ${ext} and ready and kind <> 'image'`;
  if (!f) return gone();
  const size = f.bytes as number;
  const read = async (from: number, to: number) => { // both ends included
    const parts = await sql`select n, data from media_parts where media_id = ${id} and rev = ${rev} and n between ${Math.floor(from / PART)} and ${Math.floor(to / PART)} order by n`;
    const all = Buffer.concat(parts.map((p) => p.data)), start = from - Math.floor(from / PART) * PART;
    return all.subarray(start, start + to - from + 1);
  };
  // browsers ask for films in stretches, and Safari plays them no other way. At most 3 MB is sent at a time; the browser asks for the next
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    const from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const to = Math.min(size - 1, from + 3 * PART - 1, range[1] && range[2] ? Number(range[2]) : size - 1);
    if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    return new Response((await read(from, to)) as never, { status: 206, headers: { ...head, 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': String(to - from + 1) } });
  }
  let at = 0;
  const body = new ReadableStream({
    async pull(c) {
      if (at >= size) return c.close();
      const to = Math.min(size, at + PART) - 1;
      c.enqueue(new Uint8Array(await read(at, to)));
      at = to + 1;
    },
  });
  return new Response(body, { headers: { ...head, 'accept-ranges': 'bytes', 'content-length': String(size) } });
};
