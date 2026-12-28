// Draws a form from a schema field, reads it back, and saves it.
import type { Errors, Field } from '../cms/schema';
import { imgUrl } from '../data/images';
import { upload, type Picture } from './upload';

type Config = { field: Extract<Field, { type: 'object' }>; value: Record<string, unknown>; mode: 'content' | 'settings'; docKey?: string; rev: number; preview?: string; pictures: Picture[] };
interface Part { el: HTMLElement; get(): unknown; errors(e: Errors, path: string): boolean; title?(): string }

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> & { class?: string } = {}, ...kids: (Node | string | null | undefined)[]): HTMLElementTagNameMap[K] => {
  const { class: cls, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (cls) e.className = cls;
  e.append(...kids.filter((k): k is Node | string => k !== null && k !== undefined));
  return e;
};
let ids = 0;
const blank = (f: Field): unknown =>
  f.type === 'object' ? Object.fromEntries(Object.entries(f.fields).map(([k, g]) => [k, blank(g)]))
  : f.type === 'list' ? Array.from({ length: f.fixed ? (f.min ?? 0) : 0 }, () => blank(f.item)) : f.type === 'bool' ? false : f.type === 'number' ? 0 : '';

export const startEditor = (form: HTMLFormElement) => {
  const cfg: Config = JSON.parse(form.querySelector('script')!.textContent!);
  const status = form.querySelector<HTMLElement>('[data-status]')!;
  const dialog = document.querySelector<HTMLDialogElement>('[data-picker]')!;
  let dirty = false, rev = cfg.rev;
  let shown = cfg.preview; // the preview opens the page being edited: the last one touched
  const touch = () => { dirty = true; say('Changes not saved.'); };
  const say = (t: string, cls = 'soft') => { status.textContent = t; status.className = cls; };

  /* ---------- choosing a picture ---------- */
  const pick = async (): Promise<string | null> => {
    const uploaded: Picture[] = await fetch('/api/admin/media').then((r) => (r.ok ? r.json() : [])).catch(() => []);
    return new Promise((ok) => {
      const msg = h('p', { class: 'err' });
      const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
      const tile = (p: Picture) => {
        const b = h('button', { type: 'button', class: 'p' }, h('img', { src: imgUrl(p.key, 480), alt: '', loading: 'lazy' }), h('span', {}, p.name));
        b.onclick = () => done(p.key);
        return b;
      };
      const done = (k: string | null) => { dialog.onclose = null; dialog.close(); ok(k); };
      file.onchange = async () => {
        if (!file.files?.[0]) return;
        msg.className = 'soft'; msg.textContent = 'Uploading…';
        try { done((await upload(file.files[0])).key); } catch (e) { msg.className = 'err'; msg.textContent = (e as Error).message; file.value = ''; }
      };
      const close = h('button', { type: 'button', class: 'btn alt' }, 'Cancel');
      close.onclick = () => done(null);
      dialog.onclose = () => ok(null);
      dialog.replaceChildren(h('div', { class: 'stack' },
        h('div', { class: 'row between' }, h('h2', {}, 'Choose a picture'), close),
        h('label', {}, 'Upload a new one', file), msg,
        uploaded.length ? h('h3', {}, 'Uploaded') : null, uploaded.length ? h('div', { class: 'grid' }, ...uploaded.map(tile)) : null,
        h('h3', {}, 'Already on the site'), h('div', { class: 'grid' }, ...cfg.pictures.map(tile))));
      dialog.showModal();
    });
  };

  /* ---------- one part of the form for each kind of field ---------- */
  const draw = (f: Field, value: unknown, top = false): Part => {
    const id = `f${++ids}`;
    const err = h('p', { class: 'err', id: `${id}-e`, hidden: true });
    const fail = (m: string | undefined, input?: HTMLElement) => {
      err.textContent = m ?? '';
      err.hidden = !m;
      input?.setAttribute('aria-invalid', String(!!m));
      return !!m;
    };
    const help = 'help' in f && f.help ? h('p', { class: 'help', id: `${id}-h` }, f.help) : null;

    if (f.type === 'object') {
      const v = (value ?? {}) as Record<string, unknown>;
      const parts = Object.entries(f.fields).map(([k, g]) => [k, draw(g, v[k])] as const);
      const inner = parts.map(([, p]) => p.el);
      const page = cfg.docKey === 'ventures' && typeof v.slug === 'string' ? `/ventures/${v.slug}` : undefined;
      // named groups inside a document fold away
      const el = top ? h('div', { class: 'group' }, help, ...inner) : h('details', { class: 'item' }, h('summary', {}, h('span', { class: 't' }, f.label)), h('div', { class: 'group' }, help, ...inner));
      if (page) el.addEventListener('input', () => { shown = page; });
      if (cfg.docKey === 'pages' && top) for (const [k, p] of parts) p.el.addEventListener('input', () => { shown = ['leadership', 'people'].includes(k) ? `/about/${k}` : `/${k}`; });
      return {
        el,
        get: () => Object.fromEntries(parts.map(([k, p]) => [k, p.get()])),
        errors: (e, path) => {
          const bad = parts.map(([k, p]) => p.errors(e, path ? `${path}.${k}` : k)).some(Boolean);
          if (bad && el instanceof HTMLDetailsElement) el.open = true;
          return bad;
        },
      };
    }

    if (f.type === 'list') {
      const box = h('div', { class: 'items' });
      const wide = f.item.type === 'object';
      type Row = { part: Part; el: HTMLElement; name(): void };
      let rows: Row[] = [];
      const add = h('button', { type: 'button', class: 'btn alt mini' }, `Add ${f.noun ?? 'item'}`);
      const count = () => { add.hidden = !!f.fixed || rows.length >= (f.max ?? 40); rows.forEach((r) => r.name()); };
      const place = () => { box.append(...rows.map((r) => r.el)); count(); };
      const make = (v: unknown, open = false): Row => {
        const item: Field = f.item.type === 'object' ? f.item : ({ ...f.item, label: (f.noun ?? f.item.label).replace(/^./, (c) => c.toUpperCase()) } as Field);
        const part = draw(item, v, true);
        const tool = (label: string, glyph: string, go: () => void) => {
          const b = h('button', { type: 'button', class: 'btn alt mini', title: label }, glyph);
          b.setAttribute('aria-label', label);
          b.onclick = (e) => { e.preventDefault(); go(); };
          return b;
        };
        const move = (d: number) => { const i = rows.indexOf(row), j = i + d; if (j < 0 || j >= rows.length) return; [rows[i], rows[j]] = [rows[j], rows[i]]; place(); touch(); };
        const tools = f.fixed ? null : h('div', { class: 'tools' }, tool('Move up', '↑', () => move(-1)), tool('Move down', '↓', () => move(1)), tool('Remove', '×', () => { rows = rows.filter((r) => r !== row); row.el.remove(); count(); touch(); }));
        const t = h('span', { class: 't' }), img = h('img', { alt: '', hidden: true });
        const el = wide ? h('details', { class: 'item', open }, h('summary', {}, img, t, tools), part.el) : h('div', { class: 'plain' }, part.el, tools);
        const name = () => {
          const v = part.get() as Record<string, string>;
          if (!wide) return;
          t.textContent = (f.title && v[f.title]?.replace(/\*/g, '')) || `${(f.noun ?? 'Item').replace(/^./, (c) => c.toUpperCase())} ${rows.indexOf(row) + 1}`;
          const pic = v.image || v.img;
          img.hidden = !pic;
          if (pic) { const src = imgUrl(pic, 480); if (img.getAttribute('src') !== src) img.src = src; }
        };
        const row: Row = { part, el, name };
        el.addEventListener('input', name);
        return row;
      };
      rows = (Array.isArray(value) ? value : []).map((v) => make(v));
      add.onclick = () => { const r = make(blank(f.item), true); rows.push(r); place(); r.el.querySelector<HTMLElement>('input, textarea, select')?.focus(); touch(); };
      place();
      const el = h('fieldset', { class: 'field' }, h('legend', { class: 'label' }, f.label), box, h('div', { class: 'row' }, add), help, err);
      el.style.cssText = 'border:0;margin:0;padding:0';
      box.style.marginBottom = '10px';
      return {
        el, get: () => rows.map((r) => r.part.get()),
        errors: (e, path) => {
          const own = fail(e[path]);
          return rows.map((r, i) => { const bad = r.part.errors(e, `${path}.${i}`); if (bad && r.el instanceof HTMLDetailsElement) r.el.open = true; return bad; }).some(Boolean) || own;
        },
      };
    }

    if (f.type === 'bool') {
      const input = h('input', { type: 'checkbox', checked: value === true });
      return { el: h('div', { class: 'field' }, h('label', { class: 'check' }, input, f.label), help), get: () => input.checked, errors: () => false };
    }

    const label = h('label', { htmlFor: id }, f.label, f.type !== 'number' && !f.required && !f.readonly ? h('span', { class: 'soft' }, ' (optional)') : null);

    if (f.type === 'image') {
      let key = typeof value === 'string' ? value : '';
      const img = h('img', { alt: '' });
      const btn = h('button', { type: 'button', class: 'btn alt', id }, 'Change picture');
      const show = () => { img.hidden = !key; if (key) img.src = imgUrl(key, 480); btn.textContent = key ? 'Change picture' : 'Choose picture'; };
      btn.onclick = async () => { const k = await pick(); if (k) { key = k; show(); fail(undefined, btn); touch(); el.dispatchEvent(new Event('input', { bubbles: true })); } };
      show();
      const el = h('div', { class: 'field' }, label, h('div', { class: 'pic' }, img, btn), help, err);
      return { el, get: () => key, errors: (e, p) => fail(e[p], btn) };
    }

    const long = f.type === 'textarea' || (f.type === 'heading' && (f.max ?? 0) > 200);
    const input = long ? h('textarea', { id, rows: 3 }) : h('input', { id, type: f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text' });
    if (input instanceof HTMLInputElement) {
      if (f.type === 'number') input.step = 'any';
      if (f.type === 'email') input.inputMode = 'email';
      if (f.type === 'url') { input.inputMode = 'url'; input.placeholder = 'https://'; }
    }
    input.value = value === undefined || value === null ? '' : String(value);
    if ('readonly' in f && f.readonly) input.readOnly = true;
    const hint = f.type === 'heading' ? h('p', { class: 'help', id: `${id}-h` }, 'Put *asterisks* around the words to accent.') : help;
    input.setAttribute('aria-describedby', `${id}-h ${id}-e`);
    let holder: HTMLElement = input;
    if (f.type === 'color') {
      const swatch = h('input', { type: 'color', value: input.value || '#1b2346' });
      swatch.setAttribute('aria-label', `${f.label}: pick`);
      swatch.oninput = () => { input.value = swatch.value; };
      input.addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test(input.value)) swatch.value = input.value; });
      holder = h('div', { class: 'colour' }, swatch, input);
    }
    return {
      el: h('div', { class: 'field' }, label, holder, hint, err),
      get: () => (f.type === 'number' ? (input.value === '' ? null : Number(input.value)) : input.value),
      errors: (e, p) => fail(e[p], input),
    };
  };

  const rootPart = draw(cfg.field, cfg.value, true);
  form.querySelector('[data-fields]')!.replaceChildren(rootPart.el);
  form.addEventListener('input', touch);
  form.addEventListener('submit', (e) => e.preventDefault());
  addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

  /* ---------- saving ---------- */
  const buttons = [...form.querySelectorAll<HTMLButtonElement>('[data-do]'), ...document.querySelectorAll<HTMLButtonElement>('[data-restore]')];
  const call = async (body: object) => {
    buttons.forEach((b) => (b.disabled = true));
    say('Working…');
    try {
      const r = await fetch(cfg.mode === 'content' ? `/api/admin/content/${cfg.docKey}` : '/api/admin/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const b = await r.json().catch(() => ({}));
      rootPart.errors(b.errors ?? {}, '');
      if (!r.ok) {
        say(b.error ?? 'That did not work. Please try again.', 'err');
        form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
        return null;
      }
      if (b.rev !== undefined) rev = b.rev;
      return b as { message?: string };
    } catch {
      say('No connection. Your changes are still here; try again.', 'err');
      return null;
    } finally { buttons.forEach((b) => (b.disabled = false)); }
  };
  const reload = () => { dirty = false; location.reload(); };
  const save = async (action: string) => {
    const r = await call({ action, value: rootPart.get(), rev });
    if (r) dirty = false;
    return r;
  };
  form.querySelectorAll<HTMLButtonElement>('[data-do]').forEach((b) => (b.onclick = async () => {
    const what = b.dataset.do;
    if (what === 'test') { if (dirty && !(await save('save'))) return; const r = await call({ action: 'test' }); if (r) say(r.message ?? 'Sent.', 'soft'); }
    else if (what === 'preview') {
      const tab = open('', '_blank'); // opened now, or the browser blocks it as a pop-up
      if (dirty && !(await save('save'))) { tab?.close(); return; }
      const [path, hash] = shown!.split('#');
      if (tab) tab.location.href = `${path}?preview${hash ? `#${hash}` : ''}`;
      say('Draft saved. The preview is in a new tab.');
    } else if (what === 'publish') { if (await save('publish')) reload(); }
    else if (what === 'discard') { if (confirm('Throw away this draft and go back to the published version?') && (await call({ action: 'discard', rev }))) reload(); }
    else if (await save('save')) { if (cfg.mode === 'content') reload(); else say('Saved.'); }
  }));
  document.querySelectorAll<HTMLButtonElement>('[data-restore]').forEach((b) => (b.onclick = async () => {
    if (dirty && !confirm('You have changes that are not saved. Replace them with this version?')) return;
    if (await call({ action: 'restore', version: Number(b.dataset.restore), rev })) reload();
  }));
};
