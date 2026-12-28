// Writes the media library to public/media, so that pictures and films are served as plain files: fast, and without
// reading them from the database for every visitor. Files uploaded after a build come from src/pages/media/[file].ts
// at the same addresses, until the next build writes them here too.
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { manifest, seedFile } from './seed.mjs';

const out = new URL('../public/media/', import.meta.url);
export const exportMedia = async (sql) => {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const rows = sql ? await sql`select id, kind, ext, rev, widths, sha from media where ready` : manifest.map((m) => ({ ...m, rev: 1 }));
  const original = Object.fromEntries(manifest.map((m) => [m.id, m]));
  let read = 0;
  for (const m of rows) {
    const seed = original[m.id]?.sha === m.sha ? original[m.id] : null; // unchanged: copied from the project, not downloaded
    if (m.kind === 'image') for (const w of m.widths) {
      const to = new URL(`${m.id}-r${m.rev}-${w}.webp`, out);
      if (seed) await copyFile(seedFile(m, w), to);
      else { const [f] = await sql`select data from media_files where media_id = ${m.id} and width = ${w}`; if (f) { await writeFile(to, f.data); read++; } }
    } else {
      const to = new URL(`${m.id}-r${m.rev}.${m.ext}`, out);
      if (seed) await copyFile(seedFile(m), to);
      else { await writeFile(to, Buffer.concat((await sql`select data from media_parts where media_id = ${m.id} and rev = ${m.rev} order by n`).map((r) => r.data))); read++; }
    }
  }
  console.log(`media: ${rows.length} pictures and films written${read ? `, ${read} files from the database` : ''}`);
};
