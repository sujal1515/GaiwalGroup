export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Heading text to HTML: everything is escaped, then *these words* become the accent <em>. */
export const accent = (s: string) => escapeHtml(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');

/** JSON for a <script> block: "<" is escaped, so no value can close the tag. */
export const jsonLd = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
