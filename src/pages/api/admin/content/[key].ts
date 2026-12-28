import type { APIRoute } from 'astro';
import { docs } from '../../../../cms/schema';
import { audit } from '../../../../server/auth';
import { checkDoc, isDoc, purgeCache } from '../../../../server/content';
import { db } from '../../../../server/db';
import { json } from '../../../../server/request';

/** Saves, publishes, discards or restores one document. `rev` is the draft the editor started from. */
export const POST: APIRoute = async ({ params, request, locals }) => {
  const key = params.key;
  if (!isDoc(key)) return json({ error: 'Unknown page.' }, 404);
  const sql = db(), { user } = locals, title = docs[key].title;
  const b = await request.json().catch(() => null) as { action?: string; value?: unknown; rev?: number; version?: number } | null;
  const rev = Number(b?.rev);
  if (!b || !Number.isInteger(rev)) return json({ error: 'Something went wrong. Reload the page and try again.' }, 400);

  await sql`insert into content (key) values (${key}) on conflict do nothing`;
  const conflict = () => json({ error: 'Someone else has changed this since you opened it. Reload to see their version before saving yours.' }, 409);

  if (b.action === 'discard') {
    const r = await sql`update content set draft = null, draft_rev = draft_rev + 1, draft_by = null, draft_at = null where key = ${key} and draft_rev = ${rev} returning draft_rev`;
    if (!r.length) return conflict();
    await audit(user, 'Discarded draft', title);
    return json({ ok: true, rev: r[0].draft_rev });
  }
  let value = b.value;
  if (b.action === 'restore') {
    const [v] = Number.isInteger(b.version) ? await sql`select value from content_versions where key = ${key} and id = ${b.version!}` : [];
    if (!v) return json({ error: 'That version no longer exists.' }, 404);
    value = v.value;
  } else if (b.action !== 'save' && b.action !== 'publish') return json({ error: 'Unknown action.' }, 400);

  const checked = await checkDoc(key, value);
  if (Object.keys(checked.errors).length) return json({ error: b.action === 'restore' ? 'That version uses a picture or field that no longer exists.' : 'Please check the highlighted fields.', errors: checked.errors }, 422);
  const doc = sql.json(checked.value as never);

  if (b.action !== 'publish') {
    const r = await sql`update content set draft = ${doc}, draft_rev = draft_rev + 1, draft_by = ${user.name}, draft_at = now() where key = ${key} and draft_rev = ${rev} returning draft_rev`;
    if (!r.length) return conflict();
    await audit(user, b.action === 'restore' ? 'Restored an earlier version as a draft' : 'Saved draft', title);
    return json({ ok: true, rev: r[0].draft_rev });
  }
  const next = await sql.begin(async (tx) => {
    const r = await tx`update content set published = ${doc}, published_at = now(), draft = null, draft_by = null, draft_at = null, draft_rev = draft_rev + 1 where key = ${key} and draft_rev = ${rev} returning draft_rev`;
    if (!r.length) return null;
    await tx`insert into content_versions (key, value, by) values (${key}, ${doc}, ${user.name})`;
    await tx`delete from content_versions where key = ${key} and id not in (select id from content_versions where key = ${key} order by id desc limit 50)`;
    return r[0].draft_rev as number;
  });
  if (next === null) return conflict();
  await purgeCache();
  await audit(user, 'Published', title);
  return json({ ok: true, rev: next });
};
