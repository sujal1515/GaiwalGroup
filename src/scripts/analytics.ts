// Counts page views without cookies (src/server/analytics.ts), and loads Google Analytics only with consent.
import { whenSeen } from '../lib/seen';

const path = location.pathname;
const send = (b: object) => {
  const body = JSON.stringify(b);
  if (!navigator.sendBeacon?.('/api/hit', body)) fetch('/api/hit', { method: 'POST', body, keepalive: true }).catch(() => {});
};
// crypto.randomUUID exists only on https and localhost
const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
type Gtag = (...a: unknown[]) => void;
const ga = () => (window as unknown as { gtag?: Gtag }).gtag;

export const track = (name: 'call' | 'whatsapp' | 'email' | 'form_start') => {
  send({ kind: 'event', id: uuid(), name, path });
  ga()?.('event', name);
};
/** Enquiries are counted by our server; this tells Google Analytics, if the visitor agreed to it. */
export const trackLead = (form: string) => ga()?.('event', 'generate_lead', { form });

const q = new URLSearchParams(location.search);
let from = '';
try { const r = new URL(document.referrer); if (r.host !== location.host) from = r.hostname; } catch { /* opened directly */ }
/** Where this visit began, sent with an enquiry. Kept for the tab only. */
export const visitSource = () => {
  try { return sessionStorage.getItem('gg-from') ?? ''; } catch { return ''; }
};
const began = [q.get('utm_source') ?? from, q.get('utm_medium'), q.get('utm_campaign')].filter(Boolean).join(' / ');
try { if (began && !sessionStorage.getItem('gg-from')) sessionStorage.setItem('gg-from', began); } catch { /* storage refused */ }

if (!q.has('preview')) whenSeen(() => {
  const id = uuid();
  send({ kind: 'view', id, path, referrer: from, source: q.get('utm_source'), medium: q.get('utm_medium'), campaign: q.get('utm_campaign') });
  // time the page was in front, and how far down the visitor got
  let since = document.hidden ? 0 : performance.now(), total = 0, deep = 0, told = -1;
  const reach = () => { deep = Math.max(deep, Math.min(100, Math.round(((scrollY + innerHeight) / document.documentElement.scrollHeight) * 100))); };
  addEventListener('scroll', reach, { passive: true });
  const leave = () => {
    if (since) { total += performance.now() - since; since = 0; }
    const seconds = Math.round(total / 1000);
    if (seconds > told) { told = seconds; reach(); send({ kind: 'leave', id, seconds, scroll: deep }); }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else since = performance.now(); });
  addEventListener('pagehide', leave);
});
document.addEventListener('click', (e) => {
  const href = (e.target as Element).closest?.('a')?.getAttribute('href') ?? '';
  if (href.startsWith('tel:')) track('call');
  else if (href.startsWith('mailto:')) track('email');
  else if (href.startsWith('https://wa.me/')) track('whatsapp');
});

/* ---------- Google Analytics, only after "Accept all" ---------- */
const gaId = document.documentElement.dataset.ga;
export const consent = (choice: string | null) => {
  if (!gaId) return;
  const w = window as unknown as Record<string, unknown> & { dataLayer?: unknown[]; gtag?: Gtag };
  w[`ga-disable-${gaId}`] = choice !== 'all';
  if (choice !== 'all') { // turned off again: stop, and remove its cookies
    for (const c of document.cookie.split('; ')) {
      const n = c.split('=')[0];
      if (n === '_ga' || n.startsWith('_ga_')) for (const d of ['', `;domain=.${location.hostname}`, `;domain=.${location.hostname.split('.').slice(-2).join('.')}`]) document.cookie = `${n}=;max-age=0;path=/${d}`;
    }
    return;
  }
  if (w.gtag) return;
  w.dataLayer = [];
  w.gtag = function () { w.dataLayer!.push(arguments); }; // eslint-disable-line prefer-rest-params
  w.gtag('js', new Date());
  w.gtag('config', gaId);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
  document.head.append(s);
};
