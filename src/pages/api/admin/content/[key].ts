import type { APIRoute } from 'astro';
import { complete, docs } from '../../../../cms/schema';
import { audit, can } from '../../../../server/auth';
import { changes, checkDoc, goLive, isDoc, purgeCache } from '../../../../server/content';
import { db } from '../../../../server/db';
import { json } from '../../../../server/request';

const names = async () => Object.fromEntries((await db()`select id, name from media`).map((m) => [m.id, m.name]));

/** What a draft changes on the site, or what an earlier version (?version=) would change back. */
export const GET: APIRoute = async ({ params, url }) => {
  const key = params.key;
  if (!isDoc(key)) return json({ error: 'Unknown page.' }, 404);
  const sql = db(), id = Number(url.searchParams.get('version')), { field } = docs[key];
  const [row] = await sql`select published, draft from content where key = ${key}`;
  if (!id) return json(row?.draft ? changes(key, row.published, row.draft, await names()) : []);
  const [v] = Number.isInteger(id) ? await sql`select value from content_versions where key = ${key} and id = ${id}` : [];
  return v ? json(changes(key, row.published, complete(field, v.value, row.published), await names())) : json({ error: 'That version no longer exists.' }, 404);
};

/** Saves, publishes, schedules, discards or restores one document. `rev` is the draft the editor started from. */
export const POST: APIRoute = async ({ params, request, locals }) => {
  const key = params.key;
  if (!isDoc(key)) return json({ error: 'Unknown page.' }, 404);
  const sql = db(), { user } = locals, { title, field } = docs[key];
  const b = await request.json().catch(() => null) as { action?: string; value?: unknown; rev?: number; version?: number; at?: string; note?: string; auto?: boolean } | null;
  const rev = Number(b?.rev);
  if (!b || !Number.isInteger(rev)) return json({ error: 'Something went wrong. Reload the page and try again.' }, 400);
  const conflict = () => json({ error: 'Someone else has changed this since you opened it. Reload to see their version before saving yours.', conflict: true }, 409);
  const mayPublish = can(user, 'publish');
  if (['publish', 'schedule', 'unschedule'].includes(b.action ?? '') && !mayPublish) return json({ error: 'Your account writes drafts. Ask for a review, and an editor will publish it.' }, 403);

  if (b.action === 'discard') {
    const r = await sql`update content set draft = null, draft_rev = draft_rev + 1, draft_by = null, draft_at = null, publish_at = null, publish_by = null, review_by = null where key = ${key} and draft_rev = ${rev} returning draft_rev`;
    if (!r.length) return conflict();
    await audit(user, 'Discarded draft', title);
    return json({ ok: true, rev: r[0].draft_rev });
  }
  if (b.action === 'review' || b.action === 'unschedule') {
    const review = b.action === 'review';
    const r = review
      ? await sql`update content set review_by = ${user.name} where key = ${key} and draft_rev = ${rev} and draft is not null returning draft_rev`
      : await sql`update content set publish_at = null, publish_by = null where key = ${key} and draft_rev = ${rev} returning draft_rev`;
    if (!r.length) return conflict();
    await audit(user, review ? 'Asked for a review' : 'Cancelled the schedule', title);
    return json({ ok: true, rev });
  }

  let value = b.value, at: Date | null = null;
  if (b.action === 'restore') {
    const [v] = Number.isInteger(b.version) ? await sql`select v.value, c.published from content_versions v join content c on c.key = v.key where v.key = ${key} and v.id = ${b.version!}` : [];
    if (!v) return json({ error: 'That version no longer exists.' }, 404);
    value = complete(field, v.value, v.published);
  } else if (b.action === 'schedule') {
    at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.at ?? '') ? new Date(`${b.at}:00+05:30`) : null; // the form asks for India time
    if (!at || Number.isNaN(+at) || +at < Date.now() + 60_000 || +at > Date.now() + 366 * 864e5) return json({ error: 'Choose a time in the future, within a year.' }, 422);
  } else if (b.action !== 'save' && b.action !== 'publish') return json({ error: 'Unknown action.' }, 400);

  const checked = await checkDoc(key, value);
  if (Object.keys(checked.errors).length) return json({ error: b.action === 'restore' ? 'That version uses a file or field that no longer exists.' : 'Please check the highlighted fields.', errors: checked.errors }, 422);
  const doc = sql.json(checked.value as never);

  if (b.action !== 'publish') {
    // a plain save keeps the schedule of an editor; a writer's change calls it off, so nothing unseen goes live
    const r = await sql`
      update content set draft = ${doc}, draft_rev = draft_rev + 1, draft_by = ${user.name}, draft_at = now(), review_by = ${b.action === 'schedule' || !mayPublish ? null : sql`review_by`},
        publish_at = ${at ?? (mayPublish && b.action === 'save' ? sql`publish_at` : null)}, publish_by = ${at ? user.name : mayPublish && b.action === 'save' ? sql`publish_by` : null}
      where key = ${key} and draft_rev = ${rev} returning draft_rev`;
    if (!r.length) return conflict();
    if (!b.auto) await audit(user, b.action === 'restore' ? 'Restored an earlier version as a draft' : at ? 'Scheduled' : 'Saved draft', title);
    return json({ ok: true, rev: r[0].draft_rev });
  }
  const next = await sql.begin(async (tx) => {
    const r = await tx`update content set published = ${doc}, published_at = now(), draft = null, draft_by = null, draft_at = null, publish_at = null, publish_by = null, review_by = null, draft_rev = draft_rev + 1 where key = ${key} and draft_rev = ${rev} returning draft_rev`;
    if (!r.length) return null;
    await goLive(tx, key, checked.value, user.name, String(b.note ?? '').trim().slice(0, 200));
    return r[0].draft_rev as number;
  });
  if (next === null) return conflict();
  await purgeCache();
  await audit(user, 'Published', title);
  return json({ ok: true, rev: next });
};
