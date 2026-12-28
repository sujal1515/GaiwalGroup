// The site's content: what was published in the admin panel, over the values in src/data.
import { docs, clean, type Errors } from '../cms/schema';
import { site } from '../data/site';
import { stats } from '../data/site';
import * as copy from '../data/copy';
import { ventures } from '../data/ventures';
import { allProjects } from '../data/projects';
import { leadership, partners, values, whyUs, vision, mission, quote } from '../data/people';
import { amenities } from '../data/amenities';
import { roles } from '../data/roles';
import { builtIn } from '../data/images';
import { db } from './db';
import { backendReady, env } from './env';

export const defaults = {
  site,
  home: { ...copy.home, stats, story: copy.story },
  projects: { projects: allProjects },
  ventures: { ventures },
  people: { leadership, partners, values, whyUs, vision, mission, quote },
  about: copy.about,
  careers: { roles, applyNote: copy.applyNote, perks: copy.perks },
  partner: { opportunities: copy.opportunities },
  amenities: { amenities },
  pages: copy.pages as Record<keyof typeof copy.pages, copy.PageCopy>,
};
export type Docs = typeof defaults;
export type DocKey = keyof Docs;
export const isDoc = (k: string | undefined): k is DocKey => !!k && Object.hasOwn(docs, k);

/** A saved document over its defaults, so a field added to the site later starts with its built-in value. */
export const withDefaults = <K extends DocKey>(key: K, saved: unknown): Docs[K] => {
  const base = defaults[key];
  const value = { ...base, ...(saved && typeof saved === 'object' ? saved : {}) } as Docs[K];
  // the company list is fixed by the site's own pages: logos and any new field come from the code
  if (key === 'ventures') {
    const edited = (value as Docs['ventures']).ventures;
    return { ventures: ventures.map((v) => ({ ...v, ...edited.find((e) => e.slug === v.slug), slug: v.slug, logo: v.logo })) } as Docs[K];
  }
  return value;
};

const assemble = (saved: Partial<Record<DocKey, unknown>>) => {
  const d = Object.fromEntries((Object.keys(defaults) as DocKey[]).map((k) => [k, withDefaults(k, saved[k])])) as Docs;
  const { stats, story, ...home } = d.home;
  return {
    site: d.site, home, stats, story, about: d.about, pages: d.pages, people: d.people,
    projects: d.projects.projects.filter((p) => !p.standby),
    ventures: d.ventures.ventures, amenities: d.amenities.amenities, opportunities: d.partner.opportunities,
    ...d.careers,
  };
};
export type SiteContent = ReturnType<typeof assemble> & { ga4Id: string; turnstileKey: string; preview: boolean };

const extras = (ga4Id = '', preview = false) => ({ ga4Id, preview, turnstileKey: (env('TURNSTILE_SECRET_KEY') && env('TURNSTILE_SITE_KEY')) || '' });
let lastGood: SiteContent | undefined;

/** fresh is false when the database could not be reached: the page still shows, but must not be cached. */
export const loadContent = async (preview = false): Promise<{ content: SiteContent; fresh: boolean }> => {
  if (!backendReady()) return { content: { ...assemble({}), ...extras() }, fresh: true };
  try {
    const sql = db();
    const rows = await sql`
      select key, ${preview ? sql`coalesce(draft, published)` : sql`published`} as value from content
      union all select 'settings', value from settings where key = 'settings'`;
    const saved = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const content = { ...assemble(saved), ...extras(saved.settings?.ga4Id, preview) };
    if (!preview) lastGood = content;
    return { content, fresh: true };
  } catch (e) {
    console.error('content: database unreachable, showing the last known content', e);
    return { content: lastGood ?? { ...assemble({}), ...extras() }, fresh: false };
  }
};

export const imageKeys = async () => new Set((await db()`select id from media`).map((r) => r.id as string));
export const checkDoc = async (key: DocKey, value: unknown) => {
  const errors: Errors = {};
  const uploads = await imageKeys();
  const v = clean(docs[key].field, value, '', errors, (k) => (k.startsWith('m:') ? uploads.has(k.split(':')[1]) : Object.hasOwn(builtIn, k)));
  if (key === 'ventures' && (v as Docs['ventures']).ventures.map((x) => x.slug).join() !== ventures.map((x) => x.slug).join()) errors.ventures = 'The six companies cannot be added, removed or reordered here.';
  if (key === 'home' && (v as Docs['home']).story.length !== 5) errors.story = 'The story needs five chapters.';
  return { value: v, errors };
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
