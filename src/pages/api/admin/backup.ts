import type { APIRoute } from 'astro';
import { complete, docs } from '../../../cms/schema';
import { audit } from '../../../server/auth';
import { checkDoc, isDoc } from '../../../server/content';
import { db } from '../../../server/db';
import { json } from '../../../server/request';

/** All published text and the details of every file, as one JSON file. Pictures and films themselves are not in it. */
export const GET: APIRoute = async ({ locals }) => {
  const sql = db();
  const content = Object.fromEntries((await sql`select key, published from content order by key`).filter((r) => isDoc(r.key)).map((r) => [r.key, r.published]));
  const media = await sql`select id, name, kind, ext, alt, folder, focus_x, focus_y from media where ready order by id`;
  await audit(locals.user, 'Downloaded a backup');
  return new Response(JSON.stringify({ kind: 'gaiwal-content', at: new Date().toISOString(), content, media: [...media] }, null, 1), { headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="gaiwal-content-${new Date().toISOString().slice(0, 10)}.json"` } });
};

/** Brings a backup in as drafts, so nothing changes on the site until someone has looked and published. */
export const POST: APIRoute = async ({ request, locals: { user } }) => {
  const b = await request.json().catch(() => null) as { kind?: string; content?: Record<string, unknown> } | null;
  if (b?.kind !== 'gaiwal-content' || !b.content) return json({ error: 'This is not a backup made by this panel.' }, 422);
  const sql = db(), bad: string[] = [], ready: [string, unknown][] = [];
  for (const [key, value] of Object.entries(b.content)) {
    if (!isDoc(key)) continue;
    const [now] = await sql`select published from content where key = ${key}`;
    const c = await checkDoc(key, complete(docs[key].field, value, now?.published));
    if (Object.keys(c.errors).length) bad.push(docs[key].title);
    else if (JSON.stringify(sorted(c.value)) !== JSON.stringify(sorted(now?.published))) ready.push([key, c.value]);
  }
  if (bad.length) return json({ error: `Nothing was brought in. These use files that are no longer in the library, or have something to correct: ${bad.join(', ')}.` }, 422);
  await sql.begin(async (tx) => {
    for (const [key, value] of ready) await tx`update content set draft = ${tx.json(value as never)}, draft_rev = draft_rev + 1, draft_by = ${user.name}, draft_at = now(), publish_at = null, publish_by = null, review_by = null where key = ${key}`;
  });
  await audit(user, 'Brought in a backup as drafts', ready.map(([k]) => docs[k].title).join(', '));
  return json({ ok: true, count: ready.length });
};
// the database returns keys in its own order
const sorted = (v: any): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
