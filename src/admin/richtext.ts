// The editor for formatted text. Loaded only on pages that have one.
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { LINK, type Rich } from '../cms/rich';
import { h, tool } from './dom';

export const richText = (host: HTMLElement, value: Rich, labelledby: string, changed: () => void) => {
  const body = h('div', { class: 'rt-body' }), bar = h('div', { class: 'rt-bar' }), ask = h('div', { class: 'rt-link', hidden: true }), href = h('input', { type: 'text', placeholder: '/contact or https://…', ariaLabel: 'Link goes to' });
  bar.setAttribute('role', 'toolbar');
  bar.onmousedown = (e) => e.preventDefault(); // the text keeps the cursor, so typing goes on at once
  bar.setAttribute('aria-label', 'Formatting');
  host.replaceChildren(bar, ask, body);
  const ed = new Editor({
    element: body, content: value as never,
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, code: false, codeBlock: false, strike: false, underline: false, link: { openOnClick: false, autolink: false, defaultProtocol: 'https', isAllowedUri: (u) => LINK.test(u ?? ''), HTMLAttributes: { rel: null, target: null } } })],
    editorProps: { attributes: { 'aria-labelledby': labelledby, 'aria-multiline': 'true', role: 'textbox' } },
    onUpdate: changed, onTransaction: () => paint(),
  });
  const run = () => ed.chain().focus();
  const items: [string, string, () => void, (() => boolean)?][] = [
    ['Bold', 'bold', () => run().toggleBold().run(), () => ed.isActive('bold')], ['Italic', 'italic', () => run().toggleItalic().run(), () => ed.isActive('italic')],
    ['Heading', 'h2', () => run().toggleHeading({ level: 2 }).run(), () => ed.isActive('heading', { level: 2 })], ['Small heading', 'h3', () => run().toggleHeading({ level: 3 }).run(), () => ed.isActive('heading', { level: 3 })],
    ['List', 'list', () => run().toggleBulletList().run(), () => ed.isActive('bulletList')], ['Numbered list', 'numbers', () => run().toggleOrderedList().run(), () => ed.isActive('orderedList')], ['Quote', 'quote', () => run().toggleBlockquote().run(), () => ed.isActive('blockquote')], ['Line', 'line', () => run().setHorizontalRule().run()],
    ['Link', 'link', () => { ask.hidden = !ask.hidden; if (!ask.hidden) { href.value = ed.getAttributes('link').href ?? ''; href.focus(); } }, () => ed.isActive('link')],
    ['Undo', 'undo', () => run().undo().run()],
  ];
  const buttons = items.map(([label, glyph, go, on]) => [tool(label, glyph, go), on] as const);
  bar.append(...buttons.map(([b]) => b));
  const paint = () => buttons.forEach(([b, on]) => on && b.setAttribute('aria-pressed', String(on())));
  const set = () => {
    const to = href.value.trim();
    if (to && !LINK.test(to)) { href.setAttribute('aria-invalid', 'true'); return; }
    href.removeAttribute('aria-invalid');
    ask.hidden = true;
    const c = run().extendMarkRange('link');
    if (to) c.setLink({ href: to }).run(); else c.unsetLink().run();
  };
  const ok = h('button', { type: 'button', class: 'btn mini' }, 'Set link'), off = h('button', { type: 'button', class: 'btn alt mini' }, 'Remove');
  ok.onclick = set;
  off.onclick = () => { href.value = ''; set(); };
  href.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); set(); } };
  href.oninput = (e) => e.stopPropagation(); // typing an address is not yet a change
  ask.append(href, ok, off);
  paint();
  return { get: () => ed.getJSON() as Rich, focus: () => { ed.commands.focus(); } };
};
