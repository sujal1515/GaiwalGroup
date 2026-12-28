import { icon } from './icons';

/** Makes an element. Text is always set as text, never as markup. */
export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> & { class?: string } = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] => {
  const { class: cls, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (cls) e.className = cls;
  e.append(...kids.filter((k): k is Node | string => !!k));
  return e;
};
export const ic = (name: string, size = 16) => { const t = document.createElement('template'); t.innerHTML = icon(name, size); return t.content.firstElementChild as SVGElement; };
export const button = (label: string, cls: string, go: (e: MouseEvent) => void, glyph = '') => { const b = h('button', { type: 'button', class: cls }, glyph && ic(glyph, 15), label); b.addEventListener('click', go); return b; };
/** A button that is only an icon, with its name for screen readers and as a tooltip. */
export const tool = (label: string, glyph: string, go: (e: MouseEvent) => void, cls = 'btn ghost icon mini') => { const b = h('button', { type: 'button', class: cls, title: label, ariaLabel: label }, ic(glyph)); b.addEventListener('click', go); return b; };

let shown = 0;
export const toast = (text: string, bad = false) => {
  document.querySelector('.toast')?.remove();
  const t = h('p', { class: `toast${bad ? ' bad' : ''}` }, text);
  t.setAttribute('role', bad ? 'alert' : 'status');
  const over = document.querySelector('dialog[open]');
  (over ?? document.body).append(t);
  over?.addEventListener('close', () => { if (t.parentElement === over) document.body.append(t); }, { once: true }); // still read after the window it was said in closes
  clearTimeout(shown);
  shown = window.setTimeout(() => t.remove(), bad ? 8000 : 3500);
};
/** Sends JSON and gives back the answer; throws with words that can be shown. */
export const send = async (url: string, method = 'GET', body?: unknown): Promise<any> => {
  const r = await fetch(url, { method, ...(body !== undefined && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) }).catch(() => { throw new Error('No connection. Please try again.'); });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(b.error ?? 'That did not work. Please try again.'), { body: b });
  return b;
};
/** A dialog that is removed when it closes. */
export const sheet = (cls: string, label: string, ...kids: (Node | null | undefined | false)[]) => {
  const d = h('dialog', { class: cls, ariaLabel: label }, ...kids);
  d.addEventListener('close', () => d.remove());
  let down: EventTarget | null = null;
  d.addEventListener('pointerdown', (e) => { down = e.target; });
  d.addEventListener('click', (e) => { if (e.target === d && down === d) d.close(); });
  document.body.append(d);
  d.showModal();
  return d;
};
