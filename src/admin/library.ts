// The media library: finding, adding, describing, replacing and removing files.
import { mediaUrl } from '../cms/media';
import { button, h, ic, send, sheet, toast, tool } from './dom';
import { ACCEPT, folders, found, library, thumb, upload, type Item } from './files';
import { ago, size } from './format';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const root = $('[data-library]'), grid = $('[data-grid]'), side = $('[data-folders]'), picked = $('[data-picked]'), drop = $('[data-drop]'), status = $('[data-status]'), file = $<HTMLInputElement>('[data-file]');
const q = $<HTMLInputElement>('[data-q]'), use = $<HTMLSelectElement>('[data-use]'), sort = $<HTMLSelectElement>('[data-sort]'), edit = root.dataset.edit !== undefined;
const KIND = { image: 'Picture', video: 'Film', file: 'Icon or drawing' };
let all: Item[] = [], kind = '', folder: string | null = null;
const chosen = new Set<string>();

const tile = (m: Item) => {
  const box = h('input', { type: 'checkbox', checked: chosen.has(m.id), ariaLabel: `Select ${m.name}` }), live = m.uses.filter((u) => u.live).length;
  box.onchange = () => { if (box.checked) chosen.add(m.id); else chosen.delete(m.id); card.classList.toggle('sel', box.checked); bar(); };
  const open = h('button', { type: 'button', class: 'one', title: m.name }, h('span', { class: 'im' }, thumb(m), m.kind === 'video' && h('span', { class: 'tag' }, ic('film', 13), 'Film')), h('b', {}, m.name), h('small', {}, live ? `Used in ${live} ${live === 1 ? 'place' : 'places'}` : 'Not used', m.kind === 'image' && !m.alt && h('span', { class: 'warn' }, 'No description')));
  open.onclick = () => details(m);
  const card = h('div', { class: `cell${chosen.has(m.id) ? ' sel' : ''}` }, box, open);
  return card;
};
const draw = () => {
  const names = folders(all), here = all.filter((m) => !kind || m.kind === kind);
  side.replaceChildren(...[null, ...names, ...(all.some((m) => !m.folder) ? [''] : [])].map((f) => {
    const b = h('button', { type: 'button' }, ic(f === null ? 'images' : 'folder', 16), h('span', {}, f === null ? 'All files' : f || 'No folder'), h('small', {}, String(here.filter((m) => f === null || m.folder === f).length)));
    b.setAttribute('aria-pressed', String(f === folder));
    b.onclick = () => { folder = f; draw(); };
    return b;
  }));
  const text = q.value.trim(), now = here.filter((m) => (folder === null || m.folder === folder) && found(m, text) && (use.value === 'used' ? m.uses.some((u) => u.live) : use.value === 'unused' ? !m.uses.length : use.value === 'alt' ? m.kind === 'image' && !m.alt : true));
  const by: Record<string, (a: Item, b: Item) => number> = { new: (a, b) => b.at.localeCompare(a.at), name: (a, b) => a.name.localeCompare(b.name), big: (a, b) => b.bytes - a.bytes, folder: (a, b) => a.name.localeCompare(b.name) };
  now.sort(by[sort.value]);
  const shelves: [string, Item[]][] = sort.value === 'folder' && folder === null && !text ? [...names, ''].map((f) => [f || 'No folder', now.filter((m) => m.folder === f)]) : [['', now]];
  grid.replaceChildren(...shelves.filter(([, l]) => l.length).flatMap(([t, l]) => [t && h('h2', {}, t, h('small', {}, String(l.length))), h('div', { class: 'lib' }, ...l.map(tile))]).filter((x) => !!x) as HTMLElement[]);
  if (!now.length) grid.append(h('div', { class: 'empty' }, h('p', {}, all.length ? 'Nothing matches.' : 'Nothing here yet.')));
  status.textContent = `${now.length === all.length ? '' : `${now.length} of `}${all.length} files, ${size(all.reduce((n, m) => n + m.bytes, 0))}`;
  bar();
};
const load = async (again = true) => { all = await library(again); draw(); };
const oops = (e: unknown) => toast((e as Error).message, true);

/* ---------- several at once ---------- */
const bar = () => {
  picked.hidden = !chosen.size;
  if (!chosen.size) return;
  const to = h('input', { type: 'text', placeholder: 'Folder', ariaLabel: 'Folder' });
  to.setAttribute('list', 'folders');
  picked.replaceChildren(h('b', {}, `${chosen.size} selected`), h('datalist', { id: 'folders' }, ...folders(all).map((f) => h('option', { value: f }))), to,
    button('Move', 'btn alt mini', () => void send('/api/admin/media', 'PATCH', { ids: [...chosen], folder: to.value }).then(() => { toast('Moved.'); chosen.clear(); return load(); }).catch(oops), 'folder'),
    edit && button('Delete', 'btn bad mini', () => void remove([...chosen]), 'trash') || '', tool('Clear the selection', 'close', () => { chosen.clear(); draw(); }));
};
const remove = async (ids: string[]) => {
  if (!confirm(`Delete ${ids.length === 1 ? `“${all.find((m) => m.id === ids[0])?.name}”` : `${ids.length} files`} for good? This cannot be undone.`)) return false;
  try { await send(`/api/admin/media?${ids.map((i) => `id=${i}`).join('&')}`, 'DELETE'); ids.forEach((i) => chosen.delete(i)); toast('Deleted.'); await load(); return true; } catch (e) { oops(e); return false; }
};

/* ---------- one file ---------- */
const details = (m: Item) => {
  let fx = m.focusX, fy = m.focusY;
  const dot = h('span', { class: 'dot' }), view = h('div', { class: `view${m.kind === 'image' && edit ? ' aim' : ''}` });
  const place = () => { dot.style.left = `${fx}%`; dot.style.top = `${fy}%`; };
  if (m.kind === 'video') view.append(h('video', { src: mediaUrl(m), controls: true, muted: true, playsInline: true, preload: 'metadata' }));
  else {
    const img = h('img', { src: mediaUrl(m, 1200), alt: m.alt }), wrap = h('span', { class: 'fit' }, img);
    if (m.kind === 'image' && edit) {
      wrap.append(dot);
      place();
      wrap.onclick = (e) => { const r = img.getBoundingClientRect(); fx = Math.round(((e.clientX - r.left) / r.width) * 100); fy = Math.round(((e.clientY - r.top) / r.height) * 100); fx = Math.max(0, Math.min(100, fx)); fy = Math.max(0, Math.min(100, fy)); place(); };
    }
    view.append(wrap);
  }
  const name = h('input', { type: 'text', value: m.name, maxLength: 100, id: 'm-name' }), alt = h('textarea', { value: m.alt, maxLength: 300, rows: 2, id: 'm-alt' }), dir = h('input', { type: 'text', value: m.folder, maxLength: 60, id: 'm-dir' });
  dir.setAttribute('list', 'm-folders');
  const other = h('input', { type: 'file', accept: ACCEPT[m.kind], hidden: true });
  const swap = button('Replace', 'btn alt mini', () => other.click(), 'replace');
  other.onchange = async () => {
    const f = other.files?.[0];
    if (!f) return;
    swap.disabled = true;
    try { await upload(f, { replace: m.id, asFile: m.kind === 'file', progress: (p) => { swap.textContent = `${Math.round(p * 100)}%`; } }); d.close(); toast('Replaced everywhere it is used.'); await load(); } catch (e) { oops(e); swap.disabled = false; }
  };
  const save = button('Save', 'btn', async () => {
    try {
      const body = { ids: [m.id], name: name.value, folder: dir.value, ...(alt.value.trim() !== m.alt && { alt: alt.value }), ...((fx !== m.focusX || fy !== m.focusY) && { focusX: fx, focusY: fy }) };
      const now: Item = await send('/api/admin/media', 'PATCH', body);
      all = all.map((x) => (x.id === m.id ? now : x));
      d.close();
      draw();
      toast('Saved.');
    } catch (e) { oops(e); }
  });
  const px = m.width ? `${m.width} × ${Math.round(m.width * m.ratio)} px` : '';
  const get = h('a', { class: 'btn alt mini', href: mediaUrl(m, 9999), download: `${m.name}.${m.ext}` }, ic('download', 15), 'Download');
  const facts: [string, string][] = [['Kind', `${KIND[m.kind]} (${m.ext.toUpperCase()})`], ['Size', [px, size(m.bytes)].filter(Boolean).join(', ')], ['Added', `${ago(m.at)}${m.by ? ` by ${m.by}` : ''}`]];
  const d: HTMLDialogElement = sheet('detail', m.name, view, h('div', { class: 'side-d' },
    h('header', {}, h('h2', {}, m.name), tool('Close', 'close', () => d.close())),
    h('div', { class: 'in group' },
      m.kind === 'image' && edit && h('p', { class: 'soft small' }, 'Click the picture to set the part that always stays in view when it is cropped.'),
      h('div', {}, h('label', { htmlFor: 'm-name' }, 'Name'), name),
      m.kind !== 'video' && h('div', {}, h('label', { htmlFor: 'm-alt' }, 'Description'), alt, h('p', { class: 'help' }, 'Read aloud to people who cannot see the picture, and by search engines.')),
      h('div', {}, h('label', { htmlFor: 'm-dir' }, 'Folder'), dir, h('datalist', { id: 'm-folders' }, ...folders(all).map((f) => h('option', { value: f })))),
      h('dl', { class: 'facts' }, ...facts.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('div', {}, h('p', { class: 'label' }, 'Where it is used'), m.uses.length ? h('ul', { class: 'uses' }, ...m.uses.map((u) => h('li', {}, h('a', { href: `/admin/content/${u.key}?at=${encodeURIComponent(u.path)}` }, u.where), !u.live && h('span', { class: 'soft small' }, ' in a draft')))) : h('p', { class: 'soft' }, 'Nowhere. It can be deleted safely.')),
      h('div', { class: 'row' }, edit && swap, get, edit && !m.uses.length && button('Delete', 'btn bad mini', async () => { if (await remove([m.id])) d.close(); }, 'trash'), other)),
    h('footer', { class: 'row end' }, button('Cancel', 'btn alt', () => d.close()), save)));
};

/* ---------- adding ---------- */
const addAll = async (list: File[]) => {
  const failed: string[] = [];
  let done = 0;
  for (const f of list) {
    const say = (p = 0) => { status.textContent = `Uploading ${done + 1} of ${list.length}${p ? `, ${Math.round(p * 100)}%` : ''}…`; };
    say();
    // a picture is kept in several sizes; a square PNG that is small is an icon and stays as it is
    try { await upload(f, { folder: folder ?? '', progress: say, asFile: kind === 'file' }); } catch (e) { failed.push(`${f.name}: ${(e as Error).message}`); }
    done++;
  }
  await load();
  if (failed.length) toast(failed.join(' '), true); else toast(`${list.length} ${list.length === 1 ? 'file' : 'files'} added.`);
};
$('[data-add]').onclick = () => file.click();
file.onchange = () => { const l = [...(file.files ?? [])]; file.value = ''; if (l.length) void addAll(l); };
let depth = 0;
const dragged = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', (e) => { if (dragged(e)) { depth++; drop.hidden = false; } });
addEventListener('dragleave', (e) => { if (dragged(e) && --depth <= 0) { depth = 0; drop.hidden = true; } });
addEventListener('dragover', (e) => { if (dragged(e)) e.preventDefault(); });
addEventListener('drop', (e) => { if (!dragged(e)) return; e.preventDefault(); depth = 0; drop.hidden = true; const l = [...(e.dataTransfer?.files ?? [])]; if (l.length) void addAll(l); });

[q, use, sort].forEach((x) => x.addEventListener('input', draw));
document.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((b) => (b.onclick = () => { kind = b.dataset.kind!; document.querySelectorAll('[data-kind]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); draw(); }));
load(false).then(() => {
  const want = new URLSearchParams(location.search), one = all.find((m) => m.id === want.get('open'));
  if (one) details(one);
}, (e) => grid.replaceChildren(h('p', { class: 'err' }, e.message)));
