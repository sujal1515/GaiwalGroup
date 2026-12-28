import type { APIRoute } from 'astro';
import { mediaUrl, toMedia, type MediaRow } from '../../../cms/media';
import { docs, leaves, show } from '../../../cms/schema';
import { can, type Area } from '../../../server/auth';
import { db } from '../../../server/db';
import { formNames, type FormKind } from '../../../server/enquiries';
import { json } from '../../../server/request';

interface Hit { group: string; title: string; note?: string; href: string; icon: string; image?: string }
const PLACES: [string, string, string, Area | null, string][] = [
  ['Overview', '/admin', 'dashboard', null, 'dashboard home'], ['Enquiries', '/admin/enquiries', 'inbox', 'enquiries', 'leads messages forms applications'], ['Analytics', '/admin/analytics', 'chart', 'analytics', 'visitors traffic figures'],
  ['Content', '/admin/content', 'content', 'content', 'pages text'], ['Media library', '/admin/media', 'images', 'content', 'pictures photos films videos logos'], ['Emails', '/admin/emails', 'mail', 'enquiries', 'delivery bounced'],
  ['People', '/admin/users', 'people', 'manage', 'users accounts invite roles'], ['Activity', '/admin/activity', 'activity', 'manage', 'log audit history'], ['Settings', '/admin/settings', 'settings', 'manage', 'notifications email sender analytics'], ['My account', '/admin/account', 'shield', null, 'password two-step security'],
];

/** Everything the signed-in person may open: places in this panel, the site's text, media and enquiries. */
export const GET: APIRoute = async ({ url, locals: { user } }) => {
  const q = (url.searchParams.get('q') ?? '').trim().toLowerCase().slice(0, 80);
  const has = (s: string) => s.toLowerCase().includes(q);
  const hits: Hit[] = PLACES.filter(([t, , , a, more]) => (!a || can(user, a)) && (!q || has(`${t} ${more}`))).map(([title, href, icon]) => ({ group: 'Go to', title, href, icon }));
  if (!q) return json(hits);
  const sql = db(), like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  if (can(user, 'content')) {
    for (const [k, d] of Object.entries(docs)) if (has(`${d.title} ${d.blurb}`)) hits.push({ group: 'Pages and content', title: d.title, note: d.blurb, href: `/admin/content/${k}`, icon: d.icon });
    const text: Hit[] = [];
    if (q.length > 1) for (const r of await sql`select key, coalesce(draft, published) as v from content`) {
      const d = docs[r.key];
      if (d) for (const l of leaves(d.field, r.v)) {
        if (['media', 'bool', 'color'].includes(l.field.type)) continue;
        const s = show(l.field, l.value), at = s.toLowerCase().indexOf(q);
        if (at >= 0 || l.label.toLowerCase().includes(q)) text.push({ group: 'Text on the site', title: at >= 0 ? `${at > 30 ? '…' : ''}${s.slice(Math.max(0, at - 30), at + 90)}` : l.label, note: `${d.title} › ${l.label}`, href: `/admin/content/${r.key}?at=${encodeURIComponent(l.path)}`, icon: d.icon });
      }
    }
    hits.push(...text.slice(0, 8));
    const files = await sql`select * from media where ready and (name ilike ${like} or alt ilike ${like} or folder ilike ${like}) order by name limit 8`;
    hits.push(...files.map((m) => ({ group: 'Media', title: m.name, note: m.folder || undefined, href: `/admin/media?open=${m.id}`, icon: m.kind === 'video' ? 'film' : 'image', image: m.kind === 'video' ? undefined : mediaUrl(toMedia(m as unknown as MediaRow), 480) })));
  }
  if (can(user, 'enquiries')) {
    const ref = /^(gg-)?(\d{1,9})$/.exec(q)?.[2];
    const rows = await sql`select id, ref, form, name, email from enquiries where name ilike ${like} or email ilike ${like} or phone ilike ${like} or message ilike ${like} ${ref ? sql`or ref = ${Number(ref)}` : sql``} order by created_at desc limit 6`;
    hits.push(...rows.map((e) => ({ group: 'Enquiries', title: e.name, note: `GG-${e.ref}, ${formNames[e.form as FormKind]}, ${e.email}`, href: `/admin/enquiries/${e.id}`, icon: 'inbox' })));
  }
  return json(hits);
};
