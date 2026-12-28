import type { APIRoute } from 'astro';
import { audit, can } from '../../../server/auth';
import { mediaUses, purgeCache } from '../../../server/content';
import { db } from '../../../server/db';
import { MEDIA_MAX, PROBLEMS, addMedia, endFilm, label, putFilm, startFilm } from '../../../server/media';
import { listMedia } from '../../../server/media-list';
import { json } from '../../../server/request';

export const GET: APIRoute = async () => json(await listMedia());

const EDITORS = 'Your account can add files. Ask an editor to change files that are on the site.';
const sorry = (e: unknown) => {
  const why = PROBLEMS[(e as Error).message];
  if (!why) console.error('media', e);
  return json({ error: why ?? 'This file could not be read.' }, 422);
};

/** A picture or icon, or the start and end of a film (?film=start, ?film=end). ?replace=<id> puts it in the place of another file. */
export const POST: APIRoute = async ({ request, url, locals: { user } }) => {
  const q = url.searchParams, replace = q.get('replace') || undefined, name = q.get('name') ?? '', folder = q.get('folder') ?? '';
  if (replace && !can(user, 'publish')) return json({ error: EDITORS }, 403);
  try {
    if (q.get('film') === 'start') return json({ id: await startFilm({ name, folder, replace, by: user.name, size: Number(q.get('size')), width: Number(q.get('width')), height: Number(q.get('height')) }) });
    if (Number(request.headers.get('content-length') ?? Infinity) > MEDIA_MAX) return json({ error: 'This picture is too large. Use one under 4 MB.' }, 413);
    const m = q.get('film') === 'end' ? await endFilm(q.get('id') ?? '', replace) : await addMedia(Buffer.from(await request.arrayBuffer()), { name, folder, replace, by: user.name, asFile: q.has('file') });
    if (replace) await purgeCache();
    await audit(user, replace ? 'Replaced file' : 'Added file', m.name);
    return json((await listMedia(m.id))[0]);
  } catch (e) { return sorry(e); }
};
/** One stretch of a film. */
export const PUT: APIRoute = async ({ request, url }) => {
  if (Number(request.headers.get('content-length') ?? Infinity) > MEDIA_MAX) return json({ error: PROBLEMS.cut }, 413);
  const ok = await putFilm(url.searchParams.get('film') ?? '', Number(url.searchParams.get('from')), Buffer.from(await request.arrayBuffer()));
  return ok ? json({ ok }) : json({ error: PROBLEMS.cut }, 422);
};

const pct = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 100;
/** Name, description, folder and focus of one file, or the folder of several. */
export const PATCH: APIRoute = async ({ request, locals: { user } }) => {
  const b = await request.json().catch(() => null) as { ids?: string[]; name?: string; alt?: string; folder?: string; focusX?: number; focusY?: number } | null;
  const ids = (Array.isArray(b?.ids) ? b.ids : []).filter((i) => typeof i === 'string').slice(0, 500);
  if (!b || !ids.length) return json({ error: 'Choose a file.' }, 400);
  const shown = b.alt !== undefined || b.focusX !== undefined; // these change the site at once
  if (shown && !can(user, 'publish')) {
    const uses = await mediaUses();
    if (ids.some((i) => uses[i]?.some((u) => u.live))) return json({ error: EDITORS }, 403);
  }
  const set = {
    ...(b.name !== undefined && { name: label(String(b.name)) }), ...(b.alt !== undefined && { alt: String(b.alt).trim().slice(0, 300) }), ...(b.folder !== undefined && { folder: String(b.folder).trim().slice(0, 60) }),
    ...(pct(b.focusX) && pct(b.focusY) && { focus_x: b.focusX, focus_y: b.focusY }),
  };
  if (!Object.keys(set).length) return json({ error: 'Nothing to change.' }, 400);
  const sql = db();
  await sql`update media set ${sql(set)} where id in ${sql(ids)}`;
  if (shown) await purgeCache();
  return json(ids.length === 1 ? ((await listMedia(ids[0]))[0] ?? {}) : { ok: true });
};

export const DELETE: APIRoute = async ({ url, locals: { user } }) => {
  if (!can(user, 'publish')) return json({ error: EDITORS }, 403);
  const ids = url.searchParams.getAll('id').slice(0, 200);
  if (!ids.length) return json({ error: 'Choose a file.' }, 400);
  const sql = db(), uses = await mediaUses();
  const used = ids.filter((i) => uses[i]?.length);
  if (used.length) return json({ error: `${used.length === 1 ? 'A file is' : `${used.length} files are`} in use, first under ${uses[used[0]][0].where}. Replace it there before deleting.` }, 409);
  const gone = await sql`delete from media where id in ${sql(ids)} returning name`;
  if (gone.length) await audit(user, 'Deleted from the library', gone.map((g) => g.name).join(', ').slice(0, 400));
  return json({ ok: true, count: gone.length });
};
