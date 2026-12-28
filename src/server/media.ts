import sharp from 'sharp';
import type { MediaKind } from '../cms/schema';
import { randomToken } from './crypto';
import { db } from './db';

export const PART = 1024 * 1024; // how films are kept
export const MIME: Record<string, string> = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm' };
export const MEDIA_MAX = 4 * 1024 * 1024; // the host's limit on one request
export const FILM_MAX = 40 * 1024 * 1024;
const WIDTHS = [480, 800, 1200, 1800];

export const label = (name: string) => name.replace(/\.[a-z0-9]+$/i, '').replace(/[^\p{L}\p{N} .,&’'()_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Untitled';
const newId = () => randomToken().replace(/[^a-zA-Z0-9]/g, '').slice(0, 14);

/** Checks that it is a picture and makes the sizes the site uses, as WebP. Camera data and location are dropped. */
const picture = async (input: Buffer) => {
  const src = sharp(input, { limitInputPixels: 60_000_000 });
  const meta = await src.metadata();
  if (!['jpeg', 'png', 'webp', 'heif'].includes(meta.format ?? '')) throw new Error('unsupported');
  const upright = await src.rotate().toBuffer({ resolveWithObject: true });
  const { width, height } = upright.info;
  if (width < 200) throw new Error('small');
  if (height / width > 5 || width / height > 6) throw new Error('shape');
  const widths = [...new Set([...WIDTHS.filter((w) => w < width), Math.min(width, 1800)])];
  const files = await Promise.all(widths.map((w) => sharp(upright.data).resize({ width: w }).webp({ quality: w > 1200 ? 72 : 78, effort: 4 }).toBuffer()));
  return { kind: 'image' as MediaKind, ext: 'webp', ratio: +(height / width).toFixed(4), width: widths.at(-1)!, widths, bytes: files.reduce((n, f) => n + f.length, 0), files, parts: [] as Buffer[] };
};
/** An icon or drawing, kept exactly as it is. No SVG: one can carry a script. */
const asIs = async (input: Buffer) => {
  if (input.length > 1.5 * PART) throw new Error('heavy');
  const { format, width = 0, height = 0 } = await sharp(input, { limitInputPixels: 60_000_000 }).metadata();
  if (!['jpeg', 'png'].includes(format ?? '') || !width) throw new Error('icon');
  return { kind: 'file' as MediaKind, ext: format === 'png' ? 'png' : 'jpg', ratio: +(height / width).toFixed(4), width, widths: [] as number[], bytes: input.length, files: [] as Buffer[], parts: cut(input) };
};
const cut = (b: Buffer) => Array.from({ length: Math.ceil(b.length / PART) }, (_, n) => b.subarray(n * PART, (n + 1) * PART));

/** Adds a picture, or puts it in the place of `replace`, which keeps its name, its alt text and every page that shows it. */
export const addMedia = async (input: Buffer, o: { name: string; by: string; folder?: string; asFile?: boolean; replace?: string }) => {
  const f = await (o.asFile ? asIs(input) : picture(input));
  return db().begin(async (tx) => {
    let id = newId(), rev = 1, name = label(o.name);
    if (o.replace) {
      const [old] = await tx`select id, name, kind, rev from media where id = ${o.replace} and ready for update`;
      if (!old) throw new Error('gone');
      if (old.kind !== f.kind) throw new Error('kind');
      ({ id, name } = old as unknown as { id: string; name: string }); rev = old.rev + 1;
      await tx`delete from media_files where media_id = ${id}`;
      await tx`delete from media_parts where media_id = ${id}`;
      await tx`update media set ext = ${f.ext}, ratio = ${f.ratio}, width = ${f.width}, widths = ${f.widths}, bytes = ${f.bytes}, sha = null, rev = ${rev}, focus_x = 50, focus_y = 50 where id = ${id}`;
    } else {
      await tx`insert into media (id, name, kind, ext, folder, ratio, width, widths, bytes, by) values (${id}, ${name}, ${f.kind}, ${f.ext}, ${(o.folder ?? '').slice(0, 60)}, ${f.ratio}, ${f.width}, ${f.widths}, ${f.bytes}, ${o.by})`;
    }
    for (const [i, w] of f.widths.entries()) await tx`insert into media_files (media_id, width, data) values (${id}, ${w}, ${f.files[i]})`;
    for (const [n, data] of f.parts.entries()) await tx`insert into media_parts (media_id, rev, n, data) values (${id}, ${rev}, ${n}, ${data})`;
    return { id, name };
  });
};

/** A film comes in stretches of 3 MB, as the host limits one request. It is kept apart until every one has arrived. */
export const startFilm = async (o: { name: string; size: number; width: number; height: number; by: string; folder?: string; replace?: string }) => {
  const whole = [o.size, o.width, o.height].every((n) => Number.isInteger(n) && n > 0);
  if (!whole || o.width > 8000 || o.height > 8000) throw new Error('film');
  if (o.size > FILM_MAX) throw new Error('long');
  const sql = db(), id = newId();
  if (o.replace && !(await sql`select 1 from media where id = ${o.replace} and kind = 'video' and ready`).length) throw new Error('kind');
  await sql`insert into media (id, name, kind, ext, folder, ratio, width, widths, bytes, by, ready) values (${id}, ${label(o.name)}, 'video', 'mp4', ${(o.folder ?? '').slice(0, 60)}, ${+(o.height / o.width).toFixed(4)}, ${o.width}, '{}', ${o.size}, ${o.by}, false)`;
  return id;
};
export const putFilm = async (id: string, from: number, data: Buffer) => {
  const [m] = await db()`select bytes from media where id = ${id} and not ready`;
  if (!m || !Number.isInteger(from) || from < 0 || from % (3 * PART) || data.length !== Math.min(3 * PART, m.bytes - from)) return false;
  for (const [i, d] of cut(data).entries()) await db()`insert into media_parts (media_id, rev, n, data) values (${id}, 1, ${from / PART + i}, ${d}) on conflict (media_id, rev, n) do update set data = excluded.data`;
  return true;
};
export const endFilm = async (id: string, replace?: string) => {
  const [m] = await db()`select bytes, ratio, width, (select sum(length(data)) from media_parts where media_id = m.id)::int as got, (select data from media_parts where media_id = m.id and n = 0) as head from media m where id = ${id} and not ready`;
  if (!m || m.got !== m.bytes) throw new Error('cut');
  const ext = m.head.subarray(4, 8).toString('latin1') === 'ftyp' ? 'mp4' : m.head.subarray(0, 4).equals(Buffer.from('1a45dfa3', 'hex')) ? 'webm' : '';
  if (!ext) { await db()`delete from media where id = ${id} and not ready`; throw new Error('film'); }
  return db().begin(async (tx) => {
    if (!replace) { const [r] = await tx`update media set ready = true, ext = ${ext} where id = ${id} returning id, name`; return r as unknown as { id: string; name: string }; }
    const [old] = await tx`select rev from media where id = ${replace} and kind = 'video' and ready for update`;
    if (!old) throw new Error('gone');
    await tx`delete from media_parts where media_id = ${replace}`;
    await tx`update media_parts set media_id = ${replace}, rev = ${old.rev + 1} where media_id = ${id}`;
    const [r] = await tx`update media set rev = ${old.rev + 1}, ext = ${ext}, ratio = ${m.ratio}, width = ${m.width}, bytes = ${m.bytes}, sha = null where id = ${replace} returning id, name`;
    await tx`delete from media where id = ${id}`;
    return r as unknown as { id: string; name: string };
  });
};
/** Films whose upload was given up. */
export const dropUnfinished = async () => (await db()`delete from media where not ready and created_at < now() - interval '1 day' returning id`).length;

export const PROBLEMS: Record<string, string> = {
  unsupported: 'Use a JPEG, PNG or WebP picture.', small: 'This picture is too small. Use one at least 200 pixels wide.', shape: 'This picture is too long and thin.', icon: 'Use a PNG or JPEG here.', heavy: 'This file is too large. Use one under 1.5 MB.',
  gone: 'The file you are replacing is no longer in the library.', kind: 'Replace a picture with a picture, and a film with a film.', film: 'Use an MP4 or WebM film.', long: 'This film is too large. Use one under 40 MB.', cut: 'The upload was cut short. Please try again.',
};
