import type { APIRoute } from 'astro';
import { docs } from '../../../../cms/schema';
import { audit, can } from '../../../../server/auth';
import { checkDoc, goLive, isDoc, purgeCache } from '../../../../server/content';
import { db } from '../../../../server/db';
import { json } from '../../../../server/request';

/** Publishes every draft that is not waiting for its own time: all of them, or none when one has a problem. */
export const POST: APIRoute = async ({ locals: { user } }) => {
  if (!can(user, 'publish')) return json({ error: 'Your account writes drafts. An editor publishes them.' }, 403);
  const sql = db();
  const rows = (await sql`select key, draft, draft_rev from content where draft is not null and publish_at is null`).filter((r) => isDoc(r.key));
  const ready: { key: string; rev: number; value: unknown }[] = [];
  for (const r of rows) {
    const { value, errors } = await checkDoc(r.key, r.draft);
    if (Object.keys(errors).length) return json({ error: `${docs[r.key].title} has something to correct first. Nothing was published.` }, 422);
    ready.push({ key: r.key, rev: r.draft_rev, value });
  }
  try {
    await sql.begin(async (tx) => {
      for (const r of ready) {
        const done = await tx`update content set published = ${tx.json(r.value as never)}, published_at = now(), draft = null, draft_by = null, draft_at = null, review_by = null, draft_rev = draft_rev + 1 where key = ${r.key} and draft_rev = ${r.rev} returning key`;
        if (!done.length) throw new Error('changed');
        await goLive(tx, r.key, r.value, user.name, 'Published with other drafts');
      }
    });
  } catch (e) {
    if ((e as Error).message === 'changed') return json({ error: 'Someone changed a draft just now. Nothing was published. Please try again.' }, 409);
    throw e;
  }
  await purgeCache();
  if (ready.length) await audit(user, 'Published all drafts', ready.map((r) => docs[r.key].title).join(', '));
  return json({ ok: true, count: ready.length });
};
