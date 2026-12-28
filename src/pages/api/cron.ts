import type { APIRoute } from 'astro';
import { backendReady, env } from '../../server/env';
import { same } from '../../server/crypto';
import { purgeOld } from '../../server/enquiries';
import { totals, top } from '../../server/analytics';
import { publishDue } from '../../server/content';
import { dropUnfinished } from '../../server/media';
import { retryFailed, sendMail } from '../../server/mail';
import { getSettings } from '../../server/settings';
import { json, publicUrl } from '../../server/request';

const digest = async (base: string) => {
  const s = await getSettings();
  const monday = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'long' }) === 'Monday';
  if (!s.digest || !monday || !s.notify.length) return false;
  // the seven days before today, compared with the seven before those
  const [now, before, pages] = await Promise.all([totals(7), totals(7, 1), top(7, 'path', 3)]);
  await sendMail({
    kind: 'digest', to: s.notify, subject: `Website summary: ${now.enquiries} ${now.enquiries === 1 ? 'enquiry' : 'enquiries'} in the last 7 days`,
    text: 'Here is how the website did over the last 7 days.',
    rows: [['Enquiries', `${now.enquiries} (${before.enquiries} the week before)`], ['Visitors', `${now.visitors} (${before.visitors} the week before)`], ['Pages viewed', `${now.views} (${before.views} the week before)`], ['Most visited', pages.map((p) => `${p.name}: ${p.visitors}`).join('\n')]],
    link: { label: 'See the full figures', url: `${base}/admin/analytics` },
  });
  return true;
};

/** The daily job (vercel.json). Vercel sends CRON_SECRET with it. */
export const GET: APIRoute = async ({ request }) => {
  const secret = env('CRON_SECRET');
  if (!secret || !same(request.headers.get('authorization') ?? '', `Bearer ${secret}`)) return json({ error: 'Refused.' }, 401);
  if (!backendReady()) return json({ error: 'Not set up.' }, 503);
  const results: Record<string, unknown> = {};
  let failed = false;
  for (const [name, job] of [['published', publishDue], ['unfinished', dropUnfinished], ['retried', retryFailed], ['deleted', purgeOld], ['digest', () => digest(publicUrl(request))]] as const) {
    try { results[name] = await job(); } catch (e) { failed = true; results[name] = 'failed'; console.error(`cron ${name}`, e); }
  }
  return json(results, failed ? 500 : 200);
};
