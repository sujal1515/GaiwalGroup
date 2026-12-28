// Formatted text. It is stored as a small tree, not as HTML, and only the kinds of block named here are ever
// drawn, so nothing pasted into the editor can put markup or scripts on the site. Runs in the browser and on the server.
import { escapeHtml } from '../lib/text.ts';

export interface Rich { type: string; text?: string; attrs?: Record<string, unknown>; marks?: { type: string; attrs?: Record<string, unknown> }[]; content?: Rich[] }
export const emptyRich = (): Rich => ({ type: 'doc', content: [{ type: 'paragraph' }] });

/** A page of this site, a place on the page, or a full address. */
export const LINK = /^(\/(?!\/)[^\s"<>\\]*|#[\w-]+|https:\/\/[^\s"<>]+|mailto:[^\s"<>]+|tel:\+?[\d-]+)$/;
const BLOCKS: Record<string, string[]> = {
  doc: ['paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'horizontalRule'],
  paragraph: ['text', 'hardBreak'], heading: ['text', 'hardBreak'],
  bulletList: ['listItem'], orderedList: ['listItem'], listItem: ['paragraph', 'bulletList', 'orderedList'],
  blockquote: ['paragraph', 'bulletList', 'orderedList'],
};

/** A copy with only what the site can draw. */
export const cleanRich = (v: unknown, parent = '', depth = 0): Rich | null => {
  const n = v as Rich;
  if (!n || typeof n !== 'object' || typeof n.type !== 'string' || depth > 12) return null;
  if (parent ? !BLOCKS[parent]?.includes(n.type) : n.type !== 'doc') return null;
  if (n.type === 'text') {
    if (typeof n.text !== 'string' || !n.text) return null;
    const marks = (Array.isArray(n.marks) ? n.marks : []).flatMap((m) =>
      m?.type === 'bold' || m?.type === 'italic' ? [{ type: m.type }] : m?.type === 'link' && typeof m.attrs?.href === 'string' && LINK.test(m.attrs.href) ? [{ type: 'link', attrs: { href: m.attrs.href } }] : []);
    return { type: 'text', text: n.text.replace(/\0/g, ''), ...(marks.length && { marks }) };
  }
  if (n.type === 'hardBreak' || n.type === 'horizontalRule') return { type: n.type };
  const content = (Array.isArray(n.content) ? n.content : []).flatMap((c) => cleanRich(c, n.type, depth + 1) ?? []);
  if (!content.length && /List|Item|quote/.test(n.type)) return null;
  return { type: n.type, ...(n.type === 'heading' && { attrs: { level: n.attrs?.level === 3 ? 3 : 2 } }), ...(content.length && { content }) };
};

export const plain = (n: Rich | undefined): string => (!n ? '' : n.type === 'text' ? (n.text ?? '') : n.type === 'hardBreak' ? '\n' : (n.content ?? []).map(plain).join(n.type === 'doc' || /List|quote/.test(n.type) ? '\n' : ''));

/** {name} in a text becomes the value of that name. */
export const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (all, k) => (Object.hasOwn(vars, k) ? String(vars[k]) : all));

export const renderRich = (n: Rich, vars: Record<string, string | number> = {}): string => {
  const inner = () => (n.content ?? []).map((c) => renderRich(c, vars)).join('');
  switch (n.type) {
    case 'text': {
      let h = escapeHtml(fill(n.text ?? '', vars));
      for (const m of n.marks ?? []) {
        if (m.type === 'bold') h = `<strong>${h}</strong>`;
        else if (m.type === 'italic') h = `<em class="it">${h}</em>`;
        else if (m.type === 'link') {
          const href = fill(String(m.attrs?.href ?? ''), vars);
          if (href === '#cookie-settings') h = `<button type="button" class="btn" data-cookie-open>${h}</button>`;
          else if (LINK.test(href)) h = `<a href="${escapeHtml(href)}"${href.startsWith('https:') ? ' target="_blank" rel="noopener"' : ''}>${h}</a>`;
        }
      }
      return h;
    }
    case 'doc': return inner();
    case 'paragraph': return n.content?.length ? `<p>${inner()}</p>` : '';
    case 'heading': { const t = n.attrs?.level === 3 ? 'h3' : 'h2'; return `<${t}>${inner()}</${t}>`; }
    case 'bulletList': return `<ul>${inner()}</ul>`;
    case 'orderedList': return `<ol>${inner()}</ol>`;
    case 'listItem': return `<li>${n.content?.length === 1 && n.content[0].type === 'paragraph' ? (n.content[0].content ?? []).map((c) => renderRich(c, vars)).join('') : inner()}</li>`;
    case 'blockquote': return `<blockquote>${inner()}</blockquote>`;
    case 'horizontalRule': return '<hr>';
    case 'hardBreak': return '<br>';
    default: return '';
  }
};
