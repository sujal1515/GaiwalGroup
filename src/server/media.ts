import sharp from 'sharp';
import { db } from './db';
import { randomToken } from './crypto';

const WIDTHS = [480, 800, 1200, 1800];
export const MEDIA_MAX = 4 * 1024 * 1024; // the host's limit on one request
export const mediaKey = (m: { id: string; ratio: string | number; widths: number[] }) => `m:${m.id}:${Number(m.ratio)}:${m.widths.join(',')}`;

/** Checks that it is a picture, then stores it as WebP at the widths the site uses. Camera data is dropped. */
export const addMedia = async (name: string, input: Buffer, by: string) => {
  const src = sharp(input, { limitInputPixels: 60_000_000 });
  const meta = await src.metadata();
  if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '')) throw new Error('unsupported');
  const upright = await src.rotate().toBuffer({ resolveWithObject: true });
  const { width, height } = upright.info;
  if (width < 400) throw new Error('small');
  if (height / width > 5 || width / height > 6) throw new Error('shape');
  const widths = [...new Set([...WIDTHS.filter((w) => w < width), Math.min(width, 1800)])];
  const files = await Promise.all(widths.map((w) => sharp(upright.data).resize({ width: w }).webp({ quality: w > 1200 ? 72 : 78, effort: 4 }).toBuffer()));
  const id = randomToken().replace(/[^a-zA-Z0-9]/g, '').slice(0, 14);
  const ratio = +(height / width).toFixed(4), bytes = files.reduce((n, f) => n + f.length, 0);
  const label = name.replace(/\.[a-z]+$/i, '').replace(/[^\p{L}\p{N} ._()-]/gu, ' ').trim().slice(0, 100) || 'Picture';
  await db().begin(async (sql) => {
    await sql`insert into media (id, name, ratio, widths, bytes, by) values (${id}, ${label}, ${ratio}, ${widths}, ${bytes}, ${by})`;
    for (const [i, w] of widths.entries()) await sql`insert into media_files (media_id, width, data) values (${id}, ${w}, ${files[i]})`;
  });
  return { id, name: label, ratio, widths };
};

/** The documents that show this picture, in their draft or published form. */
export const usedIn = async (id: string) =>
  (await db()`select key from content where strpos(coalesce(draft::text, ''), ${`m:${id}:`}) > 0 or strpos(coalesce(published::text, ''), ${`m:${id}:`}) > 0`).map((r) => r.key as string);
