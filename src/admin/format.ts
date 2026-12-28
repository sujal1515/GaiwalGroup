const TZ = 'Asia/Kolkata';
export const when = (d: Date | string) => new Date(d).toLocaleString('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const day = (d: Date | string) => new Date(d).toLocaleDateString('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
export const num = (n: number) => n.toLocaleString('en-IN');
export const seconds = (s: number | null) => (s === null ? '–' : s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);
export const change = (now: number, before: number) => {
  if (!before) return now ? 'None in the period before' : 'No change';
  const p = Math.round(((now - before) / before) * 100);
  return p === 0 ? 'Same as the period before' : `${Math.abs(p)}% ${p > 0 ? 'more' : 'fewer'} than the period before`;
};
const names = new Intl.DisplayNames(['en'], { type: 'region' });
export const country = (c: string) => { try { return names.of(c) ?? c; } catch { return c; } };
export const text = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
