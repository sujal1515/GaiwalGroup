// First-party analytics without cookies. A visitor is a hash that changes every day, so nobody can be
// followed from one day to the next and no address is kept. Days are Mumbai days.
import { db } from './db';
import { keyed } from './crypto';

const TZ = 'Asia/Kolkata';
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|headless|lighthouse|monitor|curl|wget|python|axios|node-fetch|go-http/i;
export const isBot = (ua: string) => !ua || BOT.test(ua);
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
export const visitorId = (ip: string, ua: string) => keyed(`visitor:${today()}`, `${ip}\0${ua}`).slice(0, 24);

export const agent = (ua: string) => ({
  device: /ipad|tablet|(android(?!.*mobile))/i.test(ua) ? 'Tablet' : /mobi|iphone|android/i.test(ua) ? 'Phone' : 'Computer',
  browser: /edg/i.test(ua) ? 'Edge' : /samsungbrowser/i.test(ua) ? 'Samsung Internet' : /opr\//i.test(ua) ? 'Opera' : /firefox|fxios/i.test(ua) ? 'Firefox' : /chrome|crios/i.test(ua) ? 'Chrome' : /safari/i.test(ua) ? 'Safari' : 'Other',
  os: /windows/i.test(ua) ? 'Windows' : /iphone|ipad/i.test(ua) ? 'iOS' : /android/i.test(ua) ? 'Android' : /mac os/i.test(ua) ? 'macOS' : /linux|cros/i.test(ua) ? 'Linux' : 'Other',
});

export const EVENTS: Record<string, string> = {
  enquiry: 'Enquiry sent', call: 'Phone tapped', whatsapp: 'WhatsApp opened', email: 'Email tapped', form_start: 'Form started',
};
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const s = (v: unknown, n = 80) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const cleanPath = (v: unknown) => {
  const p = s(v, 200);
  return p && /^\/[^\s?#]*$/.test(p) && !p.startsWith('/admin') ? p.replace(/(.)\/$/, '$1') : null;
};
const count = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);

export interface Who { ip: string; ua: string; country: string | null }
export const record = async (b: Record<string, unknown>, who: Who) => {
  const id = s(b.id, 36), path = cleanPath(b.path);
  if (!id || !UUID.test(id)) return;
  const sql = db(), visitor = visitorId(who.ip, who.ua);
  if (b.kind === 'leave') {
    await sql`update hits set seconds = greatest(seconds, ${count(b.seconds, 3600)}), scroll = greatest(scroll, ${count(b.scroll, 100)}) where id = ${id} and visitor = ${visitor}`;
    return;
  }
  if (!path) return;
  const event = b.kind === 'event';
  if (event && (!Object.hasOwn(EVENTS, String(b.name)) || b.name === 'enquiry')) return; // enquiries are counted when saved
  const a = agent(who.ua);
  const ref = s(b.referrer, 100)?.toLowerCase().replace(/^www\./, '') ?? null;
  await sql`insert into hits (id, kind, name, path, visitor, referrer, source, medium, campaign, country, device, browser, os)
    values (${id}, ${event ? 'event' : 'view'}, ${event ? String(b.name) : null}, ${path}, ${visitor}, ${ref && /^[a-z0-9.-]+$/.test(ref) ? ref : null}, ${s(b.source)}, ${s(b.medium)}, ${s(b.campaign)}, ${who.country}, ${a.device}, ${a.browser}, ${a.os})
    on conflict (id) do nothing`;
};
export const recordEnquiry = async (path: string, who: Who) => {
  const a = agent(who.ua);
  await db()`insert into hits (id, kind, name, path, visitor, country, device, browser, os) values (gen_random_uuid(), 'event', 'enquiry', ${cleanPath(path) ?? '/contact'}, ${visitorId(who.ip, who.ua)}, ${who.country}, ${a.device}, ${a.browser}, ${a.os})`;
};

export const ranges: Record<string, { label: string; days: number }> = {
  '1': { label: 'Today', days: 1 }, '7': { label: 'Last 7 days', days: 7 }, '30': { label: 'Last 30 days', days: 30 }, '90': { label: 'Last 90 days', days: 90 }, '365': { label: 'Last 12 months', days: 365 },
};
export interface Totals { visitors: number; views: number; visits: number; bounce: number | null; seconds: number | null; enquiries: number }

/** Figures for the last `days` Mumbai days, `back` periods ago. */
export const totals = async (days: number, back = 0): Promise<Totals> => {
  const sql = db();
  const [r] = await sql`
    with span as (
      select ((now() at time zone ${TZ})::date - ${days * (back + 1) - 1}::int)::timestamp at time zone ${TZ} as a,
             ((now() at time zone ${TZ})::date - ${days * back - 1}::int)::timestamp at time zone ${TZ} as b
    ), h as (select hits.* from hits, span where at >= a and at < b),
    v as (select *, case when at - lag(at) over (partition by visitor order by at) < interval '30 minutes' then 0 else 1 end as fresh from h where kind = 'view'),
    n as (select *, sum(fresh) over (partition by visitor order by at, id) as visit from v),
    g as (select visitor, visit, count(*) as pages, sum(seconds) as seconds from n group by 1, 2)
    select (select count(distinct visitor) from v)::int as visitors, (select count(*) from v)::int as views,
      (select count(*) from g)::int as visits, (select avg((pages = 1 and seconds < 10)::int) from g)::float as bounce, (select avg(seconds) from g)::float as seconds,
      (select count(*) from h where kind = 'event' and name = 'enquiry')::int as enquiries`;
  return r as unknown as Totals;
};

export const daily = async (days: number) => {
  const rows = await db()`
    with d as (select generate_series((now() at time zone ${TZ})::date - ${days - 1}::int, (now() at time zone ${TZ})::date, interval '1 day')::date as day)
    select to_char(d.day, 'YYYY-MM-DD') as day, count(distinct h.visitor)::int as visitors, count(h.id)::int as views
    from d left join hits h on h.kind = 'view' and h.at >= d.day::timestamp at time zone ${TZ} and h.at < (d.day + 1)::timestamp at time zone ${TZ}
    group by 1 order by 1`;
  return rows as unknown as { day: string; visitors: number; views: number }[];
};

const COLUMNS = { path: 'path', referrer: 'referrer', campaign: 'campaign', country: 'country', device: 'device', browser: 'browser', os: 'os', source: 'source' } as const;
export const top = async (days: number, by: keyof typeof COLUMNS, limit = 8) => {
  const sql = db();
  const rows = await sql`
    select ${sql(COLUMNS[by])} as name, count(distinct visitor)::int as visitors, count(*)::int as views, round(avg(nullif(seconds, 0)))::int as seconds
    from hits where kind = 'view' and ${sql(COLUMNS[by])} is not null and at >= ((now() at time zone ${TZ})::date - ${days - 1}::int)::timestamp at time zone ${TZ}
    group by 1 order by 2 desc, 3 desc, 1 limit ${limit}`;
  return rows as unknown as { name: string; visitors: number; views: number; seconds: number | null }[];
};
export const events = async (days: number) =>
  (await db()`select name, count(*)::int as n, count(distinct visitor)::int as visitors from hits where kind = 'event' and at >= ((now() at time zone ${TZ})::date - ${days - 1}::int)::timestamp at time zone ${TZ} group by 1 order by 2 desc`) as unknown as { name: string; n: number; visitors: number }[];
export const liveNow = async () => (await db()`select count(distinct visitor)::int as n from hits where at > now() - interval '5 minutes'`)[0].n as number;
