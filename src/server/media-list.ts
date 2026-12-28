import { toMedia, type Media, type MediaRow } from '../cms/media';
import { mediaUses } from './content';
import { db } from './db';

/** A file as the library and the picker show it. */
export interface Item extends Media { bytes: number; by: string; at: string; uses: { key: string; where: string; path: string; live: boolean }[] }

export const listMedia = async (id?: string): Promise<Item[]> => {
  const sql = db();
  const [rows, uses] = await Promise.all([sql`select * from media where ready ${id ? sql`and id = ${id}` : sql``} order by created_at desc, name`, mediaUses()]);
  return rows.map((m) => ({ ...toMedia(m as unknown as MediaRow), bytes: m.bytes, by: m.by ?? '', at: m.created_at.toISOString(), uses: uses[m.id] ?? [] }));
};
