// What every admin page has: the account menu, light or dark, search (Ctrl K), and questions before what cannot be undone.
import { icon } from './icons';

const html = document.documentElement;
/* ---------- menus ---------- */
document.querySelectorAll<HTMLButtonElement>('[data-pop]').forEach((b) => {
  const pop = document.getElementById(b.getAttribute('aria-controls')!)!;
  const set = (on: boolean) => { pop.hidden = !on; b.setAttribute('aria-expanded', String(on)); };
  b.addEventListener('click', () => set(pop.hidden!));
  document.addEventListener('click', (e) => { if (!pop.contains(e.target as Node) && !b.contains(e.target as Node)) set(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { set(false); b.focus(); } });
});

/* ---------- light or dark ---------- */
const chosen = () => { try { return localStorage.getItem('gg-theme') ?? 'auto'; } catch { return 'auto'; } };
const dark = matchMedia('(prefers-color-scheme: dark)');
const paint = () => {
  const t = chosen();
  html.dataset.theme = t === 'dark' || (t === 'auto' && dark.matches) ? 'dark' : 'light';
  document.querySelectorAll<HTMLElement>('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === t)));
};
document.querySelectorAll<HTMLElement>('[data-theme-set]').forEach((b) => b.addEventListener('click', () => { try { localStorage.setItem('gg-theme', b.dataset.themeSet!); } catch { /* the choice lasts for this page */ } paint(); }));
dark.addEventListener('change', paint);
paint();

/* ---------- asking first ---------- */
document.addEventListener('submit', (e) => {
  const q = (e.submitter as HTMLElement | null)?.dataset.ask;
  if (q && !confirm(q)) e.preventDefault();
});

/* ---------- search ---------- */
interface Hit { group: string; title: string; note?: string; href: string; icon: string; image?: string }
const box = document.querySelector<HTMLDialogElement>('[data-palette]')!;
if (/Mac|iPhone|iPad/.test(navigator.platform)) document.querySelectorAll('[data-mod]').forEach((k) => (k.textContent = '⌘ K'));
let hits: Hit[] = [], on = 0, asked = 0;
const input = Object.assign(document.createElement('input'), { type: 'search', placeholder: 'Search pages, text, media and enquiries', ariaLabel: 'Search' });
const list = Object.assign(document.createElement('div'), { className: 'hits' });
const mark = () => list.querySelectorAll('a').forEach((a, i) => { a.classList.toggle('on', i === on); if (i === on) a.scrollIntoView({ block: 'nearest' }); });
const draw = () => {
  let group = '';
  list.replaceChildren(...hits.flatMap((h) => {
    const a = Object.assign(document.createElement('a'), { href: h.href }), words = document.createElement('span');
    const b = document.createElement('b'), small = document.createElement('small');
    b.textContent = h.title; small.textContent = h.note ?? '';
    words.append(b, ...(h.note ? [small] : []));
    if (h.image) a.append(Object.assign(document.createElement('img'), { src: h.image, alt: '', className: 'thumb' }));
    else { const sq = Object.assign(document.createElement('span'), { className: 'sq' }); sq.innerHTML = icon(h.icon, 16); a.append(sq); }
    a.append(words);
    if (h.group === group) return [a];
    group = h.group;
    const k = Object.assign(document.createElement('p'), { className: 'k' });
    k.textContent = group;
    return [k, a];
  }));
  if (!hits.length) { const p = Object.assign(document.createElement('p'), { className: 'empty' }); p.textContent = input.value.trim() ? 'Nothing found.' : 'Type to search.'; list.append(p); }
  on = 0;
  mark();
};
const ask = async () => {
  const turn = ++asked;
  const r = await fetch(`/api/admin/search?q=${encodeURIComponent(input.value.trim())}`).then((x) => (x.ok ? x.json() : [])).catch(() => []);
  if (turn === asked) { hits = r; draw(); }
};
const openBox = () => {
  if (box.open) return;
  if (!box.firstChild) { const top = document.createElement('header'); top.innerHTML = icon('search'); top.append(input); box.append(top, list); }
  input.value = '';
  box.showModal();
  input.focus();
  void ask();
};
let wait = 0;
input.addEventListener('input', () => { clearTimeout(wait); wait = window.setTimeout(ask, 140); });
input.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % Math.max(1, hits.length); mark(); }
  else if (e.key === 'Enter') { e.preventDefault(); list.querySelectorAll('a')[on]?.click(); }
});
box.addEventListener('click', (e) => { if (e.target === box || (e.target as HTMLElement).closest('a')) box.close(); });
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openBox(); } });
document.querySelectorAll('[data-palette-open]').forEach((b) => b.addEventListener('click', openBox));
// on a phone the menu scrolls sideways: the open page is brought into view
const here = document.querySelector<HTMLElement>('.side nav [aria-current]'), menu = here?.closest('nav');
if (here && menu) menu.scrollLeft = here.offsetLeft - menu.offsetLeft - 60;
