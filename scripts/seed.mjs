// Brings the site's original text, pictures and films (seed/) into the CMS. It runs after every migration, before the build:
//   - a picture or film comes in once; if someone deletes or replaces it in the admin, that stands
//   - a page the CMS does not hold yet comes in as published; a page someone has edited keeps every edit, and gets only the
//     fields that did not exist when it was saved
import { readFile } from 'node:fs/promises';
import { docs, clean, complete } from '../src/cms/schema.ts';
import { content } from '../seed/content/index.ts';

export const seedDir = new URL('../seed/media/', import.meta.url);
export const manifest = JSON.parse(await readFile(new URL('../seed/media.json', import.meta.url), 'utf8'));
export const seedFile = (m, w) => new URL(w ? `${m.id}-${w}.webp` : `${m.id}.${m.ext}`, seedDir);
const PART = 1024 * 1024;

/** In batches of a few megabytes, each saved whole or not at all: the database can be far from the machine that builds. */
const media = async (sql) => {
  const done = new Set((await sql`select name from seeded`).map((r) => r.name));
  const todo = manifest.filter((m) => !done.has(`media:${m.id}`));
  for (let i = 0; i < todo.length; ) {
    const batch = [];
    for (let size = 0; i < todo.length && (!batch.length || size + todo[i].bytes < 6 * PART); i++) { batch.push(todo[i]); size += todo[i].bytes; }
    await sql.begin(async (tx) => {
      const rows = batch.map((m) => ({ id: m.id, name: m.name, kind: m.kind, ext: m.ext, alt: m.alt, folder: m.folder, ratio: m.ratio, width: m.width, widths: m.widths, bytes: m.bytes, sha: m.sha, by: 'The original site' }));
      const added = new Set((await tx`insert into media ${tx(rows)} on conflict (id) do nothing returning id`).map((r) => r.id));
      const files = [], parts = [];
      for (const m of batch.filter((b) => added.has(b.id))) {
        if (m.kind === 'image') for (const w of m.widths) files.push({ media_id: m.id, width: w, data: await readFile(seedFile(m, w)) });
        else { const d = await readFile(seedFile(m)); for (let n = 0; n * PART < d.length; n++) parts.push({ media_id: m.id, rev: 1, n, data: d.subarray(n * PART, (n + 1) * PART) }); }
      }
      if (files.length) await tx`insert into media_files ${tx(files)}`;
      for (let n = 0; n < parts.length; n += 4) await tx`insert into media_parts ${tx(parts.slice(n, n + 4))}`;
      await tx`insert into seeded ${tx(batch.map((m) => ({ name: `media:${m.id}` })))} on conflict do nothing`;
    });
  }
  if (todo.length) console.log(`seed: ${todo.length} pictures and films brought in`);
};

/** The client's own hero films (30 Dec 2026) take the place of the ones the site came with, once. A film chosen in the admin since stays. */
const HERO = { heroFilm: ['hero-film-wide', 'hero-sunrise-wide'], heroFilmTall: ['hero-film-tall', 'hero-sunrise-tall'], heroStill: ['hero-still-wide', 'hero-sunrise-still-wide'], heroStillTall: ['hero-still-tall', 'hero-sunrise-still-tall'] };
export const withHero = (v) => (v && Object.entries(HERO).every(([k, [old]]) => v[k] === old) ? { ...v, ...Object.fromEntries(Object.entries(HERO).map(([k, [, now]]) => [k, now])) } : v);
const heroFilms = (sql) => sql.begin(async (tx) => {
  await tx`select pg_advisory_xact_lock(727402)`;
  const { count } = await tx`insert into seeded (name) values ('hero:sunrise') on conflict do nothing`;
  if (!count) return;
  const [row] = await tx`select draft, published from content where key = 'brand' for update`;
  const published = withHero(row?.published), draft = withHero(row?.draft);
  if (!row || (published === row.published && draft === row.draft)) return;
  await tx`update content set published = ${published && tx.json(published)}, draft = ${draft && tx.json(draft)}, draft_rev = draft_rev + 1 where key = 'brand'`;
  if (published !== row.published) await tx`insert into content_versions (key, value, by, note) values ('brand', ${tx.json(published)}, 'The original site', 'The client\u2019s hero films')`;
  console.log('seed: the hero plays the client\u2019s films');
});

const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const same = (a, b) => JSON.stringify(sorted(a ?? null)) === JSON.stringify(sorted(b ?? null));

/** Until December 2026 the headings of seven pages were kept together under "pages". */
const HEADS = { about: 'about', leadership: 'leadership', partners: 'people', projects: 'projects', partner: 'partner', careers: 'careers', contact: 'contact' };

const text = (sql) => sql.begin(async (tx) => {
  await tx`select pg_advisory_xact_lock(727402)`; // two builds at once: one waits
  const rows = Object.fromEntries((await tx`select key, draft, published from content for update`).map((r) => [r.key, r]));
  const old = (await tx`select 1 from seeded where name = 'pages'`).length ? undefined : rows.pages;
  for (const [key, doc] of Object.entries(docs)) {
    const first = clean(doc.field, content[key], '', {});
    const row = rows[key] ?? {};
    const head = HEADS[key];
    const withHead = (v, from) => (head && from?.[head] && v?.page === undefined ? { ...v, page: { image: '', noindex: false, ...from[head] } } : v);
    const published = complete(doc.field, withHead(row.published ?? {}, old?.published), first);
    let draft = row.draft ? complete(doc.field, withHead(row.draft, old?.draft ?? old?.published), published) : null;
    if (!draft && head && old?.draft?.[head] && JSON.stringify(old.draft[head]) !== JSON.stringify(old.published?.[head])) draft = { ...published, page: { image: '', noindex: false, ...old.draft[head] } };
    if (row.published && same(row.published, published) && same(row.draft, draft)) continue;
    await tx`
      insert into content (key, published, draft, published_at) values (${key}, ${tx.json(published)}, ${draft && tx.json(draft)}, now())
      on conflict (key) do update set published = excluded.published, draft = excluded.draft, published_at = coalesce(content.published_at, excluded.published_at), draft_rev = content.draft_rev + 1`;
    if (!row.published) await tx`insert into content_versions (key, value, by, note) values (${key}, ${tx.json(published)}, 'The original site', 'As the site was built')`;
    console.log(`seed: ${row.published ? 'new fields added to' : 'brought in'} ${doc.title}`);
  }
  await tx`insert into seeded (name) values ('pages') on conflict do nothing`;
});

export const seed = async (sql) => {
  await media(sql);
  await heroFilms(sql);
  await text(sql);
  console.log('seed: up to date');
};
