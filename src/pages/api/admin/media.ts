import type { APIRoute } from 'astro';
import { docs } from '../../../cms/schema';
import { audit } from '../../../server/auth';
import { db } from '../../../server/db';
import { MEDIA_MAX, addMedia, mediaKey, usedIn } from '../../../server/media';
import { json } from '../../../server/request';

export const GET: APIRoute = async () => {
  const rows = await db()`select id, name, ratio, widths, bytes, by, created_at from media order by created_at desc limit 500`;
  return json(rows.map((m) => ({ id: m.id, key: mediaKey(m as never), name: m.name })));
};

export const POST: APIRoute = async ({ request, url, locals }) => {
  if (Number(request.headers.get('content-length') ?? Infinity) > MEDIA_MAX) return json({ error: 'This picture is too large. Use one under 4 MB.' }, 413);
  try {
    const m = await addMedia(url.searchParams.get('name') ?? '', Buffer.from(await request.arrayBuffer()), locals.user.name);
    await audit(locals.user, 'Uploaded picture', m.name);
    return json({ id: m.id, key: mediaKey(m), name: m.name });
  } catch (e) {
    const why = { unsupported: 'Use a JPEG, PNG or WebP picture.', small: 'This picture is too small. Use one at least 400 pixels wide.', shape: 'This picture is too long and thin.' }[(e as Error).message];
    if (!why) console.error('media', e);
    return json({ error: why ?? 'This file could not be read as a picture.' }, 422);
  }
};

export const DELETE: APIRoute = async ({ url, locals }) => {
  const id = url.searchParams.get('id') ?? '';
  const used = await usedIn(id);
  if (used.length) return json({ error: `This picture is in use under ${used.map((k) => docs[k]?.title ?? k).join(', ')}. Replace it there first.` }, 409);
  const [m] = await db()`delete from media where id = ${id} returning name`;
  if (m) await audit(locals.user, 'Deleted picture', m.name);
  return json({ ok: true });
};
