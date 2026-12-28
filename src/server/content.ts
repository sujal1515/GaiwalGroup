// The site's content. The database is the only source of its text, pictures and films: scripts/seed.mjs put the
// original site there. Only where there is no database at all (a preview, your own computer) are the originals shown.
import { content as original, type Docs } from '../../seed/content/index.ts';
import manifest from '../../seed/media.json' with { type: 'json' };
import { toMedia, type Library, type MediaRow } from '../cms/media';
import { checkWhole, clean, docs, idOf, leaves, show, type Errors, type Field } from '../cms/schema';
import { db } from './db';
import { backendReady, env } from './env';

export type { Docs };
export type DocKey = keyof Docs;
export const docKeys = Object.keys(docs) as DocKey[];
export const isDoc = (k: string | undefined): k is DocKey => !!k && Object.hasOwn(docs, k);

export type SiteContent = Docs & { media: Library; ga4Id: string; turnstileKey: string; preview: boolean };

const extras = (ga4Id = '', preview = false) => ({ ga4Id, preview, turnstileKey: (env('TURNSTILE_SECRET_KEY') && env('TURNSTILE_SITE_KEY')) || '' });
const originals = (): SiteContent => ({
  ...structuredClone(original), ...extras(),
  media: Object.fromEntries(manifest.map((m) => [m.id, toMedia({ ...m, rev: 1, focus_x: 50, focus_y: 50 } as MediaRow)])),
});

/** Pictures uploaded before December 2026 are written "m:<id>:…" in documents saved then. */
const tidy = (f: Field, v: any): unknown =>
  f.type === 'media' ? idOf(v)
  : f.type === 'object' ? Object.fromEntries(Object.entries(f.fields).map(([k, g]) => [k, tidy(g, v?.[k])]))
  : f.type === 'list' ? (Array.isArray(v) ? v : []).map((x) => tidy(f.item, x))
  : f.type === 'blocks' ? (Array.isArray(v) ? v : []).filter((x) => f.kinds[x?.kind]).map((x) => ({ kind: x.kind, ...(tidy(f.kinds[x.kind], x) as object) })) : v;

export const loadLibrary = async (): Promise<Library> =>
  Object.fromEntries((await db()<MediaRow[]>`select id, name, kind, ext, alt, folder, ratio, width, widths, focus_x, focus_y, rev from media where ready`).map((m) => [m.id, toMedia(m)]));

let kept: { stamp: string; content: SiteContent } | undefined;

/** fresh is false when the database could not be reached and an earlier copy is shown: that must not be cached. Null: there is no copy either. */
export const loadContent = async (preview = false): Promise<{ content: SiteContent; fresh: boolean } | null> => {
  if (!backendReady()) return { content: originals(), fresh: true };
  try {
    const sql = db();
    const [now] = await sql`select n, exists (select 1 from content where publish_at <= now() and draft is not null) as due from stamp`;
    const due = now.due && (await publishDue());
    if (!preview && !due && kept?.stamp === now.n) return { content: kept!.content, fresh: true };
    // read together, so the text and the stamp belong to the same moment
    const [r] = await sql`select (select n from stamp) as stamp, (select value->>'ga4Id' from settings where key = 'settings') as ga4,
      (select jsonb_object_agg(key, ${preview ? sql`coalesce(draft, published)` : sql`published`}) from content) as docs`;
    const lost = docKeys.filter((k) => !r.docs?.[k]);
    if (lost.length) throw new Error(`the CMS holds no ${lost.join(', ')}: run npm run db:migrate`);
    const content = { ...Object.fromEntries(docKeys.map((k) => [k, tidy(docs[k].field, r.docs[k])])), ...extras(r.ga4 ?? '', preview), media: await loadLibrary() } as SiteContent;
    if (!preview) kept = { stamp: r.stamp, content };
    return { content, fresh: true };
  } catch (e) {
    console.error('content: could not be read', e);
    return kept ? { content: kept.content, fresh: false } : null;
  }
};

/** Everything wrong with a document. Its files must exist and be of the right kind. */
export const checkDoc = async (key: DocKey, value: unknown) => {
  const errors: Errors = {};
  const kinds = Object.fromEntries((await db()`select id, kind from media where ready`).map((r) => [r.id, r.kind]));
  const v = clean(docs[key].field, value, '', errors, (id) => (Object.hasOwn(kinds, id) ? kinds[id] : undefined));
  checkWhole(key, v, errors);
  return { value: v as Docs[DocKey], errors };
};

const VERSIONS = 50;
/** Puts a value live and keeps it as a version. Runs inside a transaction. */
export const goLive = async (tx: any, key: string, value: unknown, by: string, note = '') => {
  await tx`insert into content_versions (key, value, by, note) values (${key}, ${tx.json(value)}, ${by}, ${note})`;
  await tx`delete from content_versions where key = ${key} and id not in (select id from content_versions where key = ${key} order by id desc limit ${VERSIONS})`;
};

/** Drafts whose time has come go live. Called when someone visits the site, and once a day. */
export const publishDue = async () => {
  const done = await db().begin(async (tx) => {
    const rows = await tx`select key, draft, publish_by from content where publish_at <= now() and draft is not null for update skip locked`;
    for (const r of rows) {
      await tx`update content set published = draft, published_at = now(), draft = null, draft_by = null, draft_at = null, draft_rev = draft_rev + 1, publish_at = null, publish_by = null, review_by = null where key = ${r.key}`;
      await goLive(tx, r.key, r.draft, r.publish_by ?? 'Schedule', 'Scheduled');
      await tx`insert into audit (who, action, target) values (${r.publish_by ?? 'Schedule'}, 'Published on schedule', ${docs[r.key]?.title ?? r.key})`;
    }
    return rows.length;
  });
  if (done) await purgeCache();
  return done;
};

/** Where every file is used: in what is live, and in drafts. */
export const mediaUses = async () => {
  const uses: Record<string, { key: DocKey; where: string; path: string; live: boolean }[]> = {};
  for (const r of await db()`select key, published, draft from content`) {
    if (!isDoc(r.key)) continue;
    for (const [value, live] of [[r.published, true], [r.draft, false]] as const) {
      if (!value) continue;
      for (const l of leaves(docs[r.key].field, value)) {
        const id = l.field.type === 'media' && idOf(l.value);
        if (id && !(uses[id] ??= []).some((u) => u.key === r.key && u.path === l.path)) uses[id].push({ key: r.key, where: `${docs[r.key].title} › ${l.label}`, path: l.path, live });
      }
    }
  }
  return uses;
};

export interface Change { label: string; before: string; after: string }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** What changed between two versions of a document, in words. Items that only moved are told as a new order. */
export const changes = (key: DocKey, before: unknown, after: unknown, names: Record<string, string> = {}) => {
  const out: Change[] = [];
  const say = (f: Field, v: unknown) => (f.type === 'media' ? (names[idOf(v)] ?? idOf(v)) : show(f, v)).replace(/\*/g, '');
  const all = (f: Field, v: unknown) => [...leaves(f, v)].map((l) => [l.label, say(l.field, l.value)]).filter(([, t]) => t && t !== 'No').map(([l, t]) => (l ? `${l}: ${t}` : t)).join('\n');
  const compare = (f: Field, a: any, b: any, label: string) => {
    if (same(a, b)) return;
    if (f.type === 'object') { for (const [k, g] of Object.entries(f.fields)) compare(g, a?.[k], b?.[k], label ? `${label} › ${g.label}` : g.label); return; }
    if (f.type !== 'list' && f.type !== 'blocks') {
      const x = say(f, a), y = say(f, b);
      if (x !== y) out.push({ label, before: x, after: y });
      else if (x) out.push({ label, before: '', after: f.type === 'heading' ? 'The accented words changed' : 'The formatting changed' });
      return;
    }
    const was: any[] = Array.isArray(a) ? a : [], now: any[] = Array.isArray(b) ? b : [];
    const kind = (x: any): Field | undefined => (f.type === 'blocks' ? f.kinds[x?.kind] : f.item);
    const mark = (x: any) => (f.type === 'blocks' ? undefined : x?.slug || (f.title && x?.[f.title]));
    const name = (x: any, i: number) => (f.type === 'blocks' ? `${kind(x)?.label ?? 'Block'} ${i + 1}` : f.item.type !== 'object' ? say(f.item, x) : (f.title && String(x?.[f.title] ?? '').replace(/\*/g, '')) || `${(f.noun ?? 'item').replace(/^./, (c) => c.toUpperCase())} ${i + 1}`);
    // each item now finds the one it was: the same one, else one with the same name, else the one in its place
    const from = new Map<number, number>(), free = new Set(was.keys());
    for (const test of [(x: any, y: any) => same(x, y), (x: any, y: any) => !!mark(x) && mark(x) === mark(y), (x: any, y: any, i: number, j: number) => i === j && x?.kind === y?.kind]) {
      now.forEach((y, j) => { if (from.has(j)) return; const i = [...free].find((k) => test(was[k], y, k, j)); if (i !== undefined) { from.set(j, i); free.delete(i); } });
    }
    for (const i of free) out.push({ label: `${label} › ${name(was[i], i)} › Removed`, before: kind(was[i]) ? all(kind(was[i])!, was[i]) : '', after: '' });
    now.forEach((y, j) => {
      const g = kind(y), i = from.get(j), at = f.type === 'list' && f.item.type !== 'object' ? label : `${label} › ${name(y, j)}`;
      if (!g) return;
      if (i === undefined) out.push({ label: `${label} › ${name(y, j)} › Added`, before: '', after: all(g, y) }); else compare(g, was[i], y, at);
    });
    const kept = [...from.keys()].sort((x, y) => x - y).map((j) => from.get(j)!);
    const list = (at: number[]) => at.map((i, n) => `${n + 1}. ${name(was[i], i)}`).join('\n');
    if (kept.some((v, k) => k && v < kept[k - 1])) out.push({ label: `${label} › Order`, before: list([...kept].sort((x, y) => x - y)), after: list(kept) });
  };
  compare(docs[key].field, before, after, '');
  return out;
};

export const CACHE_TAG = 'site-content';
/** Drops cached pages so the change shows on the next visit. Elsewhere than Vercel there is no cache to drop. */
export const purgeCache = async () => {
  if (!env('VERCEL')) return;
  try {
    const { dangerouslyDeleteByTag } = await import('@vercel/functions');
    await dangerouslyDeleteByTag(CACHE_TAG);
  } catch (e) {
    console.error('content: could not clear the page cache; pages refresh within 5 minutes', e);
  }
};
