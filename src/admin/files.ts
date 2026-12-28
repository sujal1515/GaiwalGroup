// Sending files to the media library, and choosing one from it.
import { focus, mediaUrl } from '../cms/media';
import type { MediaKind } from '../cms/schema';
import type { Item } from '../server/media-list';
import { h, ic, button, send, sheet, toast, tool } from './dom';

export type { Item };
const LIMIT = 3.8 * 1024 * 1024, STRETCH = 3 * 1024 * 1024; // the host refuses a request over 4.5 MB
export const ACCEPT: Record<MediaKind, string> = { image: 'image/jpeg,image/png,image/webp,image/avif,image/heic', video: 'video/mp4,video/webm', file: 'image/png,image/jpeg' };
interface Options { folder?: string; replace?: string; asFile?: boolean; progress?: (part: number) => void }

const reply = async (r: Response) => { const b = await r.json().catch(() => ({})); if (!r.ok) throw new Error(b.error ?? 'The upload did not work. Please try again.'); return b; };
const post = (url: string, method: string, body?: Blob) => fetch(url, { method, body, headers: { 'content-type': 'application/octet-stream' } }).catch(() => { throw new Error('No connection. Please try again.'); }).then(reply);

/** Sends a picture, icon or film. A picture that is too heavy is made smaller here first. */
export const upload = async (file: File, o: Options = {}): Promise<Item> => {
  const q = new URLSearchParams({ name: file.name, ...(o.folder && { folder: o.folder }), ...(o.replace && { replace: o.replace }), ...(o.asFile && { file: '1' }) });
  if (file.type.startsWith('video/')) {
    const v = h('video', { preload: 'metadata', muted: true }), src = URL.createObjectURL(file);
    const [width, height] = await new Promise<number[]>((ok, no) => { v.onloadedmetadata = () => ok([v.videoWidth, v.videoHeight]); v.onerror = () => no(new Error('This film could not be read. Use an MP4 or WebM.')); v.src = src; }).finally(() => URL.revokeObjectURL(src));
    const { id } = await post(`/api/admin/media?film=start&${q}&size=${file.size}&width=${width}&height=${height}`, 'POST');
    for (let at = 0; at < file.size; at += STRETCH) {
      const go = () => post(`/api/admin/media?film=${id}&from=${at}`, 'PUT', file.slice(at, at + STRETCH));
      await go().catch(go); // once more, for a connection that dropped
      o.progress?.(Math.min(1, (at + STRETCH) / file.size));
    }
    return post(`/api/admin/media?film=end&id=${id}&${q}`, 'POST');
  }
  let body: Blob = file;
  if (!o.asFile && (file.size > LIMIT || !/^image\/(jpeg|png|webp)$/.test(file.type))) {
    const img = await createImageBitmap(file).catch(() => { throw new Error('This file could not be read as a picture. Use a JPEG, PNG or WebP.'); });
    const k = Math.min(1, 2400 / Math.max(img.width, img.height));
    const c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) }), g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    body = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This picture could not be prepared.'))), 'image/jpeg', 0.9));
  }
  return post(`/api/admin/media?${q}`, 'POST', body);
};

let kept: Promise<Item[]> | undefined;
export const library = (again = false) => (again || !kept ? (kept = send('/api/admin/media').catch((e) => { kept = undefined; throw e; })) : kept);

/** The file itself, small: a picture, the first moment of a film, or a drawing on a plain ground. */
export const thumb = (m: Item) => {
  if (m.kind === 'video') return h('video', { src: `${mediaUrl(m)}#t=0.1`, muted: true, preload: 'metadata', playsInline: true });
  const i = h('img', { src: mediaUrl(m, 480), alt: m.alt, loading: 'lazy', decoding: 'async' });
  i.style.objectPosition = focus(m) ?? '';
  if (m.folder === 'Logos' || m.kind === 'file') i.className = 'whole';
  return i;
};
export const found = (m: Item, q: string) => !q || `${m.name} ${m.alt} ${m.folder}`.toLowerCase().includes(q.toLowerCase());
export const folders = (all: Item[]) => [...new Set(all.map((m) => m.folder).filter(Boolean))].sort();

/** Opens the library to choose a file of one of these kinds. */
export const pick = (accept: MediaKind[], current = ''): Promise<Item | null> => new Promise((ok) => {
  let chosen: Item | null = null, all: Item[] = [], folder = '';
  const search = h('input', { type: 'search', placeholder: 'Search by name or description', ariaLabel: 'Search' }), chips = h('div', { class: 'tabs' }), grid = h('div', { class: 'lib' });
  const file = h('input', { type: 'file', accept: accept.map((k) => ACCEPT[k]).join(','), hidden: true });
  const add = button('Upload', 'btn', () => file.click(), 'upload');
  const take = (m: Item) => { chosen = m; box.close(); };
  const draw = () => {
    const fit = all.filter((m) => accept.includes(m.kind));
    chips.replaceChildren(...['', ...folders(fit)].map((f) => { const b = button(f || 'All', '', () => { folder = f; draw(); }); b.setAttribute('aria-pressed', String(f === folder)); return b; }));
    const now = fit.filter((m) => (!folder || m.folder === folder) && found(m, search.value.trim()));
    grid.replaceChildren(...now.map((m) => {
      const b = h('button', { type: 'button', class: `one${m.id === current ? ' on' : ''}`, title: m.name }, h('span', { class: 'im' }, thumb(m)), h('b', {}, m.name));
      b.onclick = () => take(m);
      return b;
    }), ...(now.length ? [] : [h('p', { class: 'empty' }, 'Nothing here. Try another folder or upload a file.')]));
  };
  file.onchange = async () => {
    const f = file.files?.[0];
    if (!f) return;
    add.disabled = true;
    add.replaceChildren('Uploading…');
    try {
      const m = await upload(f, { folder, asFile: !accept.includes('image') && !f.type.startsWith('video/'), progress: (p) => add.replaceChildren(`Uploading ${Math.round(p * 100)}%`) });
      void library(true);
      take(m);
    } catch (e) { toast((e as Error).message, true); add.disabled = false; add.replaceChildren(ic('upload', 15), 'Upload'); file.value = ''; }
  };
  search.oninput = draw;
  const box = sheet('picker', 'Choose from the media library',
    h('header', {}, h('h2', {}, accept[0] === 'video' ? 'Choose a film' : accept[0] === 'file' ? 'Choose an icon or drawing' : 'Choose a picture'), h('div', { class: 'row' }, add, tool('Close', 'close', () => box.close())), file),
    h('div', { class: 'bar' }, search, chips), grid);
  box.addEventListener('close', () => ok(chosen));
  grid.append(h('p', { class: 'empty' }, 'Loading…'));
  library().then((l) => { all = l; draw(); }, (e) => grid.replaceChildren(h('p', { class: 'err' }, e.message)));
});
