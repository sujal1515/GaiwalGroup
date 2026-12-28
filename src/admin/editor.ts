// Draws a form from a schema field, reads it back, saves drafts by itself, shows them beside the form, and publishes.
import { focus, mediaUrl } from '../cms/media';
import { plain, type Rich } from '../cms/rich';
import { blank, idOf, type Doc, type Errors, type Field, type ObjectField } from '../cms/schema';
import { button, h, ic, send, sheet, toast, tool } from './dom';
import { library, pick, thumb, type Item } from './files';

interface Config {
  field: ObjectField; value: Record<string, unknown>; mode: 'content' | 'settings'; rev: number;
  docKey?: string; sections?: Doc['sections']; preview?: string; hasDraft?: boolean; publishAt?: string; review?: boolean; mayPublish?: boolean;
  links?: { href: string; label: string }[]; share?: { image: string; site: string; host: string };
}
interface Change { label: string; before: string; after: string }
interface Part {
  el: HTMLElement; get(): unknown;
  errors(e: Errors, path: string): number; // how many are shown
  seek(path: string[]): HTMLElement | null; // opens what is folded and gives the input
}
const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
let ids = 0;

export const startEditor = async (form: HTMLFormElement) => {
  const cfg: Config = JSON.parse(form.querySelector('script')!.textContent!);
  const content = cfg.mode === 'content', status = document.querySelector<HTMLElement>('[data-status]')!;
  const files = new Map<string, Item>();
  if (content) for (const m of await library().catch(() => [])) files.set(m.id, m);
  let rev = cfg.rev, dirty = false, draft = !!cfg.hasDraft, stuck = false, shown = cfg.preview ?? '/', timer = 0;
  const say = (t: string, state = '') => { status.textContent = t; status.dataset.state = state; };
  const touch = () => {
    dirty = true;
    say('Editing…', 'busy');
    if (content && !stuck) { clearTimeout(timer); timer = window.setTimeout(() => void save({ auto: true }), 1500); }
  };

  // while drafts save by themselves, a field is only marked wrong once it has been visited
  let soft = false, waiting = 0;
  const met = new WeakSet<Element>();
  form.addEventListener('focusout', (e) => { const el = (e.target as Element).closest('.field'); if (el) met.add(el); });

  /* ---------- one part of the form for each kind of field ---------- */
  const draw = (f: Field, value: unknown, top = false): Part => {
    const id = `f${++ids}`, err = h('p', { class: 'err', id: `${id}-e`, hidden: true });
    const fail = (m: string | undefined, input?: HTMLElement) => {
      if (m && soft && !met.has(err.parentElement!)) { waiting++; return 0; }
      err.textContent = m ?? ''; err.hidden = !m; input?.setAttribute('aria-invalid', String(!!m)); return m ? 1 : 0;
    };
    const help = f.help ? h('p', { class: 'help', id: `${id}-h` }, f.help) : null;

    if (f.type === 'object') {
      const v = (value ?? {}) as Record<string, unknown>;
      const parts = Object.entries(f.fields).map(([k, g]) => [k, draw(g, v[k])] as const);
      const map = new Map(parts), inner = parts.map(([, p]) => p.el);
      const seo = f.ui === 'seo' ? searchCard(map) : null;
      const el = top ? h('div', { class: 'group' }, help, ...inner, seo) : h('details', { class: 'item', open: true }, h('summary', {}, ic('right', 14), h('span', { class: 't' }, f.label)), h('div', { class: 'group' }, help, ...inner, seo));
      return {
        el, get: () => Object.fromEntries(parts.map(([k, p]) => [k, p.get()])),
        errors: (e, path) => { const n = parts.reduce((s, [k, p]) => s + p.errors(e, path ? `${path}.${k}` : k), 0); if (n && el instanceof HTMLDetailsElement) el.open = true; return n; },
        seek: ([k, ...rest]) => { if (el instanceof HTMLDetailsElement) el.open = true; return map.get(k)?.seek(rest) ?? null; },
      };
    }
    if (f.type === 'list' || f.type === 'blocks') return drawList(f, value, id, err, help, fail);

    if (f.type === 'bool') {
      const input = h('input', { type: 'checkbox', checked: value === true, id });
      return { el: h('div', { class: 'field' }, h('label', { class: 'check' }, input, f.label), help), get: () => input.checked, errors: () => 0, seek: () => input };
    }
    const optional = f.type !== 'number' && f.type !== 'select' && !f.required;
    const label = h('label', { htmlFor: id, id: `${id}-l` }, f.label, optional && h('span', { class: 'opt' }, 'optional'));

    if (f.type === 'select') {
      const input = h('select', { id }, ...Object.entries(f.options).map(([k, t]) => h('option', { value: k, selected: k === value }, t)));
      return { el: h('div', { class: 'field' }, label, input, help, err), get: () => input.value, errors: (e, p) => fail(e[p], input), seek: () => input };
    }
    if (f.type === 'media') {
      let now = idOf(value);
      const im = h('span', { class: 'im' }), name = h('b'), about = h('small');
      const change = button('Choose', 'btn alt mini', async () => { const m = await pick(f.accept, now); if (m) { files.set(m.id, m); set(m.id); } });
      const clear = tool('Remove', 'close', () => set(''));
      change.id = id;
      change.setAttribute('aria-labelledby', `${id}-l ${id}`);
      const show = () => {
        const m = files.get(now);
        im.replaceChildren(m ? thumb(m) : ic(f.accept[0] === 'video' ? 'film' : 'image', 20));
        name.textContent = m ? m.name : now ? 'File not found' : 'Nothing chosen';
        about.textContent = m ? (m.alt || (m.kind === 'image' ? 'No description yet' : m.folder)) : '';
        change.textContent = now ? 'Change' : 'Choose';
        clear.hidden = !now || !!f.required;
      };
      const set = (k: string) => { now = k; show(); fail(undefined, change); el.dispatchEvent(new Event('input', { bubbles: true })); };
      const el = h('div', { class: 'field', }, label, h('div', { class: 'media' }, im, h('span', { class: 'w' }, name, about), change, clear), help, err);
      (el as HTMLElement & { media?: () => string }).media = () => now;
      show();
      return { el, get: () => now, errors: (e, p) => fail(e[p], change), seek: () => change };
    }
    if (f.type === 'rich') {
      const host = h('div', { class: 'rt' }, h('p', { class: 'soft small' }, 'Loading the editor…'));
      let rt: { get(): Rich; focus(): void } | undefined;
      label.removeAttribute('for');
      const el = h('div', { class: 'field' }, label, host, help, err);
      const ready = import('./richtext').then((m) => { rt = m.richText(host, value as Rich, `${id}-l`, () => el.dispatchEvent(new Event('input', { bubbles: true }))); });
      ready.catch(() => host.replaceChildren(h('p', { class: 'err' }, 'The editor could not load. Reload the page to edit this text.')));
      host.tabIndex = -1;
      return { el, get: () => rt?.get() ?? value, errors: (e, p) => fail(e[p], host), seek: () => { void ready.then(() => rt?.focus()); return host; } };
    }

    const long = f.type === 'textarea' || (f.type === 'heading' && (f.max ?? 0) > 200);
    const input = long ? h('textarea', { id, rows: 3 }) : h('input', { id, type: f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text' });
    if (input instanceof HTMLInputElement) {
      if (f.type === 'number') input.step = 'any';
      if (f.type === 'email') input.inputMode = 'email';
      if (f.type === 'url') { input.inputMode = 'url'; input.placeholder = 'https://'; }
      if (f.type === 'link') input.setAttribute('list', 'pages');
    }
    input.value = value === undefined || value === null ? '' : String(value);
    input.setAttribute('aria-describedby', `${id}-h ${id}-e`);
    // how much room is left, once it matters
    const max = f.type === 'number' || f.type === 'date' || f.type === 'color' ? 0 : (f.max ?? 300), left = h('span', { class: 'count' });
    const count = () => { const n = input.value.trim().length; left.textContent = max && n > max * 0.7 ? `${n} of ${max}` : ''; left.classList.toggle('over', n > max); };
    input.addEventListener('input', count);
    count();
    label.append(left);
    let holder: HTMLElement = input;
    if (f.type === 'color') {
      const swatch = h('input', { type: 'color', value: input.value || '#1b2346', ariaLabel: `${f.label}: pick` });
      swatch.oninput = () => { input.value = swatch.value; };
      input.addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test(input.value)) swatch.value = input.value; });
      holder = h('div', { class: 'colour' }, swatch, input);
    }
    if (f.type === 'heading') {
      const accent = tool('Accent the selected words', 'italic', () => {
        const a = input.selectionStart ?? 0, b = input.selectionEnd ?? 0;
        if (a === b) return toast('Select the words to accent first.');
        const s = input.value, was = s.slice(a, b);
        input.setRangeText(was.includes('*') ? was.replace(/\*/g, '') : `*${was.trim()}*`, a, b, 'select');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      });
      holder = h('div', { class: 'with' }, input, accent);
    }
    return {
      el: h('div', { class: 'field' }, label, holder, help, err),
      get: () => (f.type === 'number' ? (input.value === '' ? null : Number(input.value)) : input.value),
      errors: (e, p) => fail(e[p], input), seek: () => input,
    };
  };

  /* ---------- lists and blocks: rows that can be added, copied, moved and removed ---------- */
  const drawList = (f: Extract<Field, { type: 'list' | 'blocks' }>, value: unknown, id: string, err: HTMLElement, help: HTMLElement | null, fail: (m?: string) => number): Part => {
    type Row = { part: Part; el: HTMLElement; kind?: string; name(): void };
    const box = h('div', { class: 'items' }), fixed = f.type === 'list' && f.fixed, wide = f.type === 'blocks' || f.item.type === 'object', max = f.max ?? 40;
    const pictures = f.type === 'list' && f.item.type === 'media';
    if (pictures) box.classList.add('pics');
    let rows: Row[] = [];
    const moved = () => { rows.forEach((r) => r.name()); add.hidden = !!fixed || rows.length >= max; el.dispatchEvent(new Event('input', { bubbles: true })); };
    const value1 = (r: Row) => (r.kind ? { kind: r.kind, ...(r.part.get() as object) } : r.part.get());
    const put = (at: number, v: unknown, focusIt = true) => {
      const r = make(v, true);
      rows.splice(at, 0, r);
      box.insertBefore(r.el, rows[at + 1]?.el ?? null);
      moved();
      if (focusIt) { r.el.querySelector<HTMLElement>('input, textarea, select, .group button')?.focus(); r.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    };
    const make = (v: any, open = false): Row => {
      const noun = f.type === 'list' ? (f.noun ?? 'item') : '';
      const item: Field = f.type === 'blocks' ? f.kinds[v.kind] : f.item.type === 'object' ? f.item : ({ ...f.item, label: upper(noun) } as Field);
      const part = draw(item, v, true);
      const step = (d: number) => { const i = rows.indexOf(row), j = i + d; if (j < 0 || j >= rows.length) return; [rows[i], rows[j]] = [rows[j], rows[i]]; box.append(...rows.map((r) => r.el)); moved(); };
      const away = () => {
        const i = rows.indexOf(row), old = value1(row);
        rows.splice(i, 1);
        row.el.remove();
        moved();
        const t = h('button', { type: 'button', class: 'link' }, 'Undo');
        toast('Removed.');
        document.querySelector('.toast')?.append(t);
        t.onclick = () => { document.querySelector('.toast')?.remove(); put(Math.min(i, rows.length), old, false); };
      };
      const grip = h('span', { class: 'grip', title: 'Drag to move' }, ic('grip', 15));
      const stop = (go: () => void) => (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); go(); };
      const tools = fixed ? null : h('span', { class: 'tools' }, tool('Move up', 'arrow-up', stop(() => step(-1))), tool('Move down', 'arrow-down', stop(() => step(1))), wide && tool('Copy', 'copy', stop(() => { if (rows.length < max) put(rows.indexOf(row) + 1, copyOf(value1(row))); })), tool('Remove', 'trash', stop(away)));
      const t = h('span', { class: 't' }), sub = h('span', { class: 's' }), im = h('span', { class: 'im', hidden: true });
      const node = wide ? h('details', { class: 'item', open }, h('summary', {}, !fixed && grip, ic('right', 14), im, t, sub, tools), part.el) : h('div', { class: 'plain' }, !fixed && grip, part.el, tools);
      const row: Row = {
        part, el: node, kind: f.type === 'blocks' ? v.kind : undefined,
        name: () => {
          if (!wide) return;
          const now = part.get() as Record<string, unknown>;
          const first = f.type === 'list' ? (f.title && String(now[f.title] ?? '')) : String(now.heading ?? now.quote ?? now.caption ?? '') || (now.body ? plain(now.body as Rich) : '');
          t.textContent = f.type === 'blocks' ? (item as ObjectField).label : first?.replace(/\*/g, '') || `${upper(noun)} ${rows.indexOf(row) + 1}`;
          sub.textContent = f.type === 'blocks' ? String(first).replace(/\*/g, '').slice(0, 60) : now.standby ? 'Held back' : now.live === false ? 'Not on the site' : '';
          const m = files.get(idOf(now.logo ?? now.image ?? now.img ?? now.still));
          im.hidden = !m;
          if (m && im.dataset.id !== `${m.id}${m.rev}`) { im.dataset.id = `${m.id}${m.rev}`; im.replaceChildren(thumb(m)); }
        },
      };
      node.addEventListener('input', () => queueMicrotask(row.name));
      // dragging starts from the grip only, so text in the row can still be selected
      grip.addEventListener('pointerdown', () => { node.draggable = true; });
      (node as HTMLElement).addEventListener('dragstart', (e) => { if (!node.draggable) return; e.stopPropagation(); e.dataTransfer!.effectAllowed = 'move'; e.dataTransfer!.setData('text/plain', ''); node.classList.add('drag'); });
      node.addEventListener('dragend', () => { node.draggable = false; node.classList.remove('drag'); const order = [...box.children]; if (rows.some((r, i) => order[i] !== r.el)) { rows.sort((a, b) => order.indexOf(a.el) - order.indexOf(b.el)); moved(); } });
      return row;
    };
    box.addEventListener('dragover', (e) => {
      const d = [...box.children].find((c) => c.classList.contains('drag'));
      if (!d) return;
      e.preventDefault();
      const over = [...box.children].find((c) => c !== d && (() => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2 && (!pictures || e.clientY > r.top - r.height / 2 && e.clientX < r.left + r.width / 2 || e.clientY < r.top); })());
      if (over !== d.nextElementSibling || !over) box.insertBefore(d, over ?? null);
    });
    const add = f.type === 'blocks'
      ? h('div', { class: 'kinds' }, h('p', { class: 'label' }, 'Add a block'), h('div', { class: 'row' }, ...Object.entries(f.kinds).map(([k, g]) => button(g.label, 'btn alt mini', () => put(rows.length, { kind: k, ...(blank(g) as object) }), KINDS[k]))))
      : button(`Add ${f.noun ?? 'item'}`, 'btn alt mini', async () => {
        if (f.item.type !== 'media') return put(rows.length, blank(f.item));
        const m = await pick(f.item.accept);
        if (m) { files.set(m.id, m); put(rows.length, m.id, false); }
      }, 'plus');
    rows = (Array.isArray(value) ? value : []).map((v) => make(v));
    box.append(...rows.map((r) => r.el));
    const el = h('fieldset', { class: 'field' }, h('legend', { class: 'label' }, f.label, !fixed && rows.length > 0 && h('span', { class: 'opt' }, String(rows.length))), help, box, add, err);
    el.id = id;
    rows.forEach((r) => r.name());
    add.hidden = !!fixed || rows.length >= max;
    return {
      el, get: () => rows.map(value1),
      errors: (e, path) => rows.reduce((n, r, i) => { const bad = r.part.errors(e, `${path}.${i}`); if (bad && r.el instanceof HTMLDetailsElement) r.el.open = true; return n + bad; }, fail(e[path])),
      seek: ([i, ...rest]) => { const r = rows[Number(i)]; if (!r) return add; if (r.el instanceof HTMLDetailsElement) r.el.open = true; return r.part.seek(rest) ?? r.el.querySelector('summary'); },
    };
  };
  /** A copy cannot keep the address of the first, as each page needs its own. */
  const copyOf = (v: any) => (v && typeof v === 'object' && typeof v.slug === 'string' ? { ...structuredClone(v), slug: `${v.slug}-copy`, ...('live' in v && { live: false }) } : structuredClone(v));

  /* ---------- how the page looks in search results and when shared ---------- */
  const searchCard = (parts: Map<string, Part>) => {
    const host = cfg.share?.host ?? '', t = h('b'), u = h('span', { class: 'u' }, host), d = h('p'), im = h('span', { class: 'im' }), st = h('b'), sd = h('p');
    const now = () => {
      const g = (k: string) => String(parts.get(k)?.get() ?? '').replace(/\*/g, '').trim();
      const name = cfg.share?.site ?? '', title = g('title') ? `${g('title')} | ${name}` : name, pic = files.get(idOf(parts.get('image')?.get()) || cfg.share?.image || '');
      t.textContent = st.textContent = title.length > 62 ? `${title.slice(0, 60)}…` : title;
      d.textContent = sd.textContent = g('description').slice(0, 158) + (g('description').length > 158 ? '…' : '');
      if (pic && im.dataset.id !== pic.id) { im.dataset.id = pic.id; const i = h('img', { src: mediaUrl(pic, 800), alt: '' }); i.style.objectPosition = focus(pic) ?? ''; im.replaceChildren(i); }
    };
    now();
    form.addEventListener('input', () => queueMicrotask(now));
    return h('div', { class: 'seo' }, h('div', {}, h('p', { class: 'label' }, 'In Google'), h('div', { class: 'g' }, u, t, d)), parts.has('image') && h('div', {}, h('p', { class: 'label' }, 'When shared'), h('div', { class: 'sh' }, im, h('div', {}, h('span', { class: 'u' }, host), st, sd))));
  };

  /* ---------- the form, a tab for each section ---------- */
  const top = Object.entries(cfg.field.fields).map(([k, f]) => [k, draw(f, cfg.value[k], f.type === 'object')] as const), byKey = new Map(top);
  const listed = cfg.sections ?? (Object.values(cfg.field.fields).every((f) => f.type === 'object') && top.length > 1 ? top.map(([k]) => [cfg.field.fields[k].label, [k]] as [string, string[]]) : [['', top.map(([k]) => k)] as [string, string[]]]);
  const panels = listed.map(([title, keys]) => {
    const seo = keys.includes('noindex') && !byKey.has('page') ? searchCard(byKey) : null;
    const panel = h('div', { class: 'group', role: 'tabpanel' }, ...keys.map((k) => byKey.get(k)!.el), seo), n = h('span', { class: 'bad', hidden: true });
    const tab = h('button', { type: 'button', role: 'tab' }, title, n);
    tab.onclick = () => open(panels.findIndex((p) => p.tab === tab));
    return { title, keys, panel, tab, n };
  });
  let at = 0;
  const open = (i: number) => {
    at = i;
    panels.forEach((p, j) => { p.panel.hidden = i !== j; p.tab.setAttribute('aria-selected', String(i === j)); p.tab.tabIndex = i === j ? 0 : -1; });
    if (cfg.docKey === 'legal') aim(`/${panels[i].keys[0]}`);
  };
  const bar = h('div', { class: 'tabs', role: 'tablist' }, ...panels.map((p) => p.tab));
  bar.onkeydown = (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { open((at + d + panels.length) % panels.length); panels[at].tab.focus(); } };
  form.querySelector('[data-fields]')!.replaceChildren(...[
    cfg.field.help && h('p', { class: 'note' }, cfg.field.help), panels.length > 1 && bar, ...panels.map((p) => p.panel),
    h('datalist', { id: 'pages' }, ...(cfg.links ?? []).map((l) => h('option', { value: l.href }, l.label))),
  ].filter((x) => !!x) as HTMLElement[]);
  const get = () => Object.fromEntries(top.map(([k, p]) => [k, p.get()]));
  const showErrors = (e: Errors, go: boolean) => {
    let first = -1;
    soft = !go;
    waiting = 0;
    panels.forEach((p, i) => { const n = p.keys.reduce((s, k) => s + byKey.get(k)!.errors(e, k), 0); p.n.hidden = !n; p.n.textContent = String(n); if (n && first < 0) first = i; });
    if (go && first >= 0) { open(first); form.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden]) [aria-invalid="true"]')?.focus(); }
    return Object.keys(e).length;
  };

  /* ---------- the preview beside the form ---------- */
  const pane = document.querySelector<HTMLElement>('[data-pane]'), frame = pane?.querySelector('iframe');
  const address = () => { const [p, hash] = shown.split('#'); return `${p}?preview${hash ? `#${hash}` : ''}`; };
  const aim = (path: string) => { if (path === shown) return; shown = path; if (pane && !pane.hidden) refresh(); };
  let loaded = '', ready = false, kept = cfg.value, turn = () => {}; // `kept` is what was last saved: only that can be shown
  const refresh = () => {
    if (!frame || !pane || pane.hidden) return;
    const w = frame.contentWindow, y = loaded === shown ? (w?.scrollY ?? 0) : 0;
    frame.onload = () => { ready = true; if (y) frame.contentWindow?.scrollTo(0, y); };
    if (loaded === shown && ready) w?.location.reload(); else { loaded = shown; frame.src = address(); }
    ready = false;
  };
  const fit = () => { // the page is drawn at a real screen's width and made smaller to fit
    if (!frame || !pane || pane.hidden) return;
    const w = Number(pane.dataset.width), room = frame.parentElement!, k = Math.min(1, room.clientWidth / w);
    frame.style.cssText = `width:${w}px;height:${room.clientHeight / k}px;scale:${k};margin-left:${Math.max(0, (room.clientWidth - w * k) / 2)}px`;
  };
  const setPane = (on: boolean) => { if (!pane) return; pane.hidden = !on; form.parentElement!.classList.toggle('split', on); document.querySelector('[data-toggle]')?.setAttribute('aria-pressed', String(on)); try { localStorage.setItem('gg-preview', on ? '1' : '0'); } catch { /* not kept */ } fit(); if (on) refresh(); };
  if (pane && frame) {
    new ResizeObserver(fit).observe(frame.parentElement!);
    pane.querySelectorAll<HTMLElement>('[data-w]').forEach((b) => b.addEventListener('click', () => { pane.dataset.width = b.dataset.w!; pane.querySelectorAll('[data-w]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); fit(); }));
    document.querySelector('[data-toggle]')?.addEventListener('click', () => setPane(pane.hidden));
  }
  // the preview follows the company or extra page being edited
  if (cfg.docKey === 'ventures' || cfg.docKey === 'extra') {
    const key = cfg.docKey === 'ventures' ? 'ventures' : 'pages', base = cfg.docKey === 'ventures' ? '/ventures/' : '/', list = byKey.get(key)!;
    let row = 0;
    turn = () => { const slug = (kept[key] as { slug: string }[])[row]?.slug; if (slug) aim(base + slug); };
    const follow = (e: Event) => { const i = [...list.el.querySelector('.items')!.children].findIndex((r) => r.contains(e.target as Node)); if (i >= 0) { row = i; turn(); } };
    list.el.addEventListener('focusin', follow);
    list.el.addEventListener('click', follow);
    turn();
  }

  /* ---------- saving ---------- */
  const url = content ? `/api/admin/content/${cfg.docKey}` : '/api/admin/settings';
  let busy: Promise<unknown> = Promise.resolve();
  const call = (body: () => object, go = true): Promise<any> => {
    const next = busy.then(async () => {
      try {
        const b = await send(url, 'POST', { ...body(), rev });
        if (b.rev !== undefined) rev = b.rev;
        showErrors({}, false);
        return b;
      } catch (e) {
        const { errors = {}, conflict } = (e as { body?: { errors?: Errors; conflict?: boolean } }).body ?? {};
        const n = showErrors(errors, go);
        if (conflict) stuck = true;
        const marked = n - waiting;
        if (n && !marked) say(`Not saved yet: ${n} ${n === 1 ? 'field' : 'fields'} to fill in`, 'busy');
        else say(n ? `Not saved: ${n} ${n === 1 ? 'field needs' : 'fields need'} attention` : (e as Error).message, 'bad');
        if (go && !n) toast((e as Error).message, true);
        return null;
      }
    });
    busy = next;
    return next;
  };
  const save = async ({ auto = false } = {}) => {
    clearTimeout(timer);
    if (!dirty) return true;
    say('Saving…', 'busy');
    dirty = false;
    let sent = kept;
    const r = await call(() => ({ action: 'save', value: (sent = get()), auto }), !auto);
    if (!r) { dirty = true; return false; }
    kept = sent;
    const was = shown;
    turn();
    draft = content;
    if (!dirty) say(content ? 'Draft saved' : 'Saved', 'good');
    buttons();
    if (shown === was) refresh();
    return true;
  };
  const done = (note: string) => { dirty = false; sessionStorage.setItem('gg-note', note); location.reload(); };

  /* ---------- looking at what changed ---------- */
  const listOf = (all: Change[]) => all.length ? h('ol', { class: 'diff' }, ...all.map((c) => h('li', {}, h('p', { class: 'k' }, c.label), c.before && h('p', { class: 'was' }, c.before), c.after && h('p', { class: 'now' }, c.after)))) : h('p', { class: 'empty' }, 'No differences.');
  const head = (d: () => HTMLDialogElement, title: string) => h('header', {}, h('h2', {}, title), tool('Close', 'close', () => d().close()));
  const review = async () => {
    if (!(await save())) return;
    if (!draft) return toast('Nothing has changed since the last time this was published.');
    const all: Change[] | null = await send(url).catch((e) => { toast(e.message, true); return null; });
    if (!all) return;
    const note = h('input', { type: 'text', maxLength: 200, placeholder: 'What changed, for the history (optional)', ariaLabel: 'Note' }), when = h('input', { type: 'datetime-local', ariaLabel: 'India time' });
    const go = async (body: object, said: string) => { const r = await call(() => body); if (r) done(said); else d.close(); };
    const later = h('div', { class: 'row', hidden: true }, when, button('Schedule', 'btn', () => void go({ action: 'schedule', value: get(), at: when.value }, 'Scheduled.')), h('span', { class: 'soft small' }, 'India time'));
    const d: HTMLDialogElement = sheet('review', 'Review changes', head(() => d, `${all.length} ${all.length === 1 ? 'change' : 'changes'} to publish`), h('div', { class: 'in' }, listOf(all)),
      h('footer', {}, cfg.mayPublish ? h('div', { class: 'stack' }, note, later, h('div', { class: 'row end' }, button('Schedule for later', 'btn alt', () => { later.hidden = !later.hidden; }, 'schedule'), button('Publish now', 'btn', () => void go({ action: 'publish', value: get(), note: note.value }, 'Published. The site is up to date.'), 'globe')))
        : h('div', { class: 'row between' }, h('p', { class: 'soft small' }, 'An editor will see your draft on the overview.'), button('Ask for a review', 'btn', () => void go({ action: 'review' }, 'Your draft is waiting for a review.'), 'send'))));
  };
  const history = (el: HTMLTemplateElement) => {
    const right = h('div', { class: 'in' }, h('p', { class: 'empty' }, 'Choose a version to see how it differs from the site now.')), list = el.content.cloneNode(true) as DocumentFragment;
    list.querySelectorAll<HTMLButtonElement>('[data-version]').forEach((b) => (b.onclick = async () => {
      d.querySelectorAll('[data-version]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      const all: Change[] = await send(`${url}?version=${b.dataset.version}`).catch((e) => { toast(e.message, true); return []; });
      right.replaceChildren(h('div', { class: 'row between' }, h('p', { class: 'soft' }, all.length ? `Going back would change ${all.length} ${all.length === 1 ? 'thing' : 'things'}.` : 'This is what the site shows now.'),
        all.length > 0 && button('Bring back as a draft', 'btn mini', async () => {
          if (draft && !confirm('This replaces the current draft. Continue?')) return;
          clearTimeout(timer);
          if (await call(() => ({ action: 'restore', version: Number(b.dataset.version) }))) done('Brought back as a draft. Publish it when you are ready.');
        }, 'undo')), listOf(all));
    }));
    const d: HTMLDialogElement = sheet('review wide', 'History', head(() => d, 'History'), h('div', { class: 'two' }, h('div', { class: 'in' }, list), right));
  };

  const actions: Record<string, () => void> = {
    save: () => void (dirty ? save() : toast(content ? 'Everything is saved.' : 'Saved.')),
    publish: () => void review(),
    open: async () => { const tab = window.open('', '_blank'); if (await save()) { if (tab) tab.location.href = address(); } else tab?.close(); }, // opened now, or the browser blocks it as a pop-up
    history: () => history(document.querySelector<HTMLTemplateElement>('[data-history]')!),
    unschedule: async () => { if (await call(() => ({ action: 'unschedule' }))) done('The schedule is cancelled. The draft is still here.'); },
    discard: async () => { if (confirm('Throw away this draft and go back to what the site shows?')) { clearTimeout(timer); if (await call(() => ({ action: 'discard' }))) done('Draft discarded.'); } },
    test: async () => { if (!(await save())) return; const r = await call(() => ({ action: 'test' })); if (r) { say('', ''); toast(r.message ?? 'Sent.'); } },
  };
  const all = document.querySelectorAll<HTMLButtonElement>('[data-do]');
  const buttons = () => all.forEach((b) => { if (b.dataset.do === 'discard') b.hidden = !draft; });
  all.forEach((b) => b.addEventListener('click', () => actions[b.dataset.do!]()));
  buttons();
  form.addEventListener('input', touch);
  form.addEventListener('submit', (e) => e.preventDefault());
  addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); actions.save(); } });
  addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

  open(0);
  if (pane) { let on = innerWidth > 1180; try { on &&= localStorage.getItem('gg-preview') !== '0'; } catch { /* shown */ } setPane(on); }
  const goTo = new URLSearchParams(location.search).get('at')?.split('.');
  if (goTo && byKey.has(goTo[0])) {
    open(panels.findIndex((p) => p.keys.includes(goTo[0])));
    const el = byKey.get(goTo[0])!.seek(goTo.slice(1));
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'center' });
  }
  const note = sessionStorage.getItem('gg-note');
  if (note) { sessionStorage.removeItem('gg-note'); toast(note); }
};
const KINDS: Record<string, string> = { text: 'content', picture: 'image', split: 'split', cards: 'grid', gallery: 'images', film: 'film', quote: 'quote', faq: 'faq', cta: 'megaphone', form: 'form' };
