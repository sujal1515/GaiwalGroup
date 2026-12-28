type Day = { label: string; visitors: number; views: number };
const NS = 'http://www.w3.org/2000/svg';
const el = (tag: string, a: Record<string, string | number>, text?: string) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
};
const nice = (max: number) => {
  if (max <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 8, 10].map((m) => m * p).find((v) => v >= max && v % 4 === 0) ?? Math.ceil(max / 4) * 4;
};

export const drawDays = (root: HTMLElement) => {
  const days: Day[] = JSON.parse(root.dataset.days!);
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  let at = -1, show = (_: number) => {};
  const draw = () => {
    const w = root.clientWidth, h = 240, l = 44, r = 14, t = 14, b = 28;
    if (!w) return;
    const top = nice(Math.max(...days.map((d) => d.visitors)));
    const x = (i: number) => (days.length === 1 ? (l + w - r) / 2 : l + (i / (days.length - 1)) * (w - l - r));
    const y = (v: number) => t + (1 - v / top) * (h - t - b);
    const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
    for (let k = 0; k <= 4; k++) {
      const v = (top / 4) * k;
      svg.append(el('line', { x1: l, x2: w - r, y1: y(v), y2: y(v), stroke: k ? '#e6e8ed' : '#c5cad6' }), el('text', { x: l - 10, y: y(v) + 4, 'text-anchor': 'end' }, v.toLocaleString('en-IN')));
    }
    const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor((w - l) / 90))));
    days.forEach((d, i) => { if ((days.length - 1 - i) % every === 0) svg.append(el('text', { x: x(i), y: h - 6, 'text-anchor': i === days.length - 1 && days.length > 1 ? 'end' : i === 0 && days.length > 1 ? 'start' : 'middle' }, d.label)); });
    const pts = days.map((d, i) => `${x(i)},${y(d.visitors)}`);
    if (days.length > 1) {
      svg.append(el('path', { d: `M${x(0)},${y(0)} L${pts.join(' L')} L${x(days.length - 1)},${y(0)}Z`, fill: '#2f5fd0', opacity: 0.1 }));
      svg.append(el('path', { d: `M${pts.join(' L')}`, fill: 'none', stroke: '#2f5fd0', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    }
    const hair = el('line', { y1: t, y2: h - b, stroke: '#8a92a6', visibility: 'hidden' });
    const dot = el('circle', { r: 5, fill: '#2f5fd0', stroke: '#fff', 'stroke-width': 2, cx: x(days.length - 1), cy: y(days.at(-1)!.visitors) });
    svg.append(hair, dot);
    root.replaceChildren(svg, tip);
    show = (i) => {
      at = i;
      const on = i >= 0, d = days[on ? i : days.length - 1], cx = x(on ? i : days.length - 1);
      tip.hidden = !on;
      hair.setAttribute('visibility', on ? 'visible' : 'hidden');
      hair.setAttribute('x1', String(cx)); hair.setAttribute('x2', String(cx));
      dot.setAttribute('cx', String(cx)); dot.setAttribute('cy', String(y(d.visitors)));
      if (!on) return;
      const n = document.createElement('b');
      n.textContent = `${d.visitors.toLocaleString('en-IN')} ${d.visitors === 1 ? 'visitor' : 'visitors'}`;
      tip.replaceChildren(n, `${d.views.toLocaleString('en-IN')} pages viewed, ${d.label}`);
      const tw = tip.offsetWidth;
      tip.style.left = `${cx + 12 + tw > w ? Math.max(0, cx - 12 - tw) : cx + 12}px`;
    };
    svg.addEventListener('pointermove', (e) => {
      const px = (e as PointerEvent).clientX - root.getBoundingClientRect().left;
      show(days.length === 1 ? 0 : Math.max(0, Math.min(days.length - 1, Math.round(((px - l) / (w - l - r)) * (days.length - 1)))));
    });
    svg.addEventListener('pointerleave', () => show(-1));
  };
  root.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); show(Math.max(0, Math.min(days.length - 1, (at < 0 ? days.length - 1 : at) + d))); }
  });
  root.addEventListener('blur', () => show(-1));
  new ResizeObserver(draw).observe(root);
};
