// Site-wide behaviour: reveals, header, menus, counters, tilt, forms, cookies.
// Smooth scroll, parallax and the pinned stepper live in ./motion and load on desktop only.
import type { Stepper } from './motion';
import { consent, track, trackLead, visitSource } from './analytics';
import { whenSeen } from '../lib/seen';

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const desktop = window.matchMedia('(min-width: 900px)');
const getLenis = () => (window as any).__lenis as { stop(): void; start(): void; scrollTo(y: number): void } | undefined;
const steppers: Stepper[] = [];

/* ---------- first-paint intro ---------- */
requestAnimationFrame(() => document.body.classList.add('is-loaded'));

/* ---------- words ---------- */
// wrap every word of an element in spans, keeping inline markup such as <em>
const wrapWords = (el: HTMLElement, cls: string, inner: boolean) => {
  const words: HTMLElement[] = [];
  const walk = (node: Node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const part of (n.textContent || '').split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); continue; }
          const w = document.createElement('span');
          w.className = cls;
          if (inner) {
            const s = document.createElement('span');
            s.textContent = part;
            s.style.setProperty('--wi', String(words.length));
            w.appendChild(s);
          } else w.textContent = part;
          words.push(w);
          frag.appendChild(w);
        }
        n.replaceWith(frag);
      } else if (n.nodeType === Node.ELEMENT_NODE) walk(n);
    });
  };
  walk(el);
  return words;
};
// headings below the first screen rise word by word as they come into view
// (the first screen is left alone: its heading is often the page's largest paint)
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll<HTMLElement>(':is(.h1, .h2, .display)[data-reveal]').forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight) return;
    wrapWords(el, 'w', true);
    el.classList.add('is-words');
  });
}

/* ---------- words that take their colour as they are read ---------- */
// each word fills smoothly from grey to its colour while its line climbs from low on the screen to the
// middle; several texts can share one run (data-scrub on each)
const scrubs = matchMedia('(prefers-reduced-motion: reduce)').matches ? [] :
  [...document.querySelectorAll<HTMLElement>('[data-scrub]')].map((el) => ({ el, words: wrapWords(el, 'sw', false), at: -1 }));
if (scrubs.length) {
  let queued = false;
  const EDGE = 5; // how many words are part-way through at once
  const paint = () => {
    queued = false;
    const vh = innerHeight;
    for (const s of scrubs) {
      const r = s.el.getBoundingClientRect();
      if (s.at >= 0 && (r.bottom < -vh || r.top > vh * 2)) continue;
      const start = vh * 0.86, end = vh * 0.42;
      const p = Math.min(1, Math.max(0, (start - r.top) / (start - end + r.height * 0.8)));
      const at = p * (s.words.length + EDGE);
      if (at === s.at) continue;
      s.words.forEach((w, i) => {
        const fill = Math.min(1, Math.max(0, (at - i) / EDGE)).toFixed(2);
        if (w.dataset.f !== fill) { w.dataset.f = fill; w.style.setProperty('--f', fill); }
      });
      s.at = at;
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  paint();
}

/* ---------- reveal on scroll ---------- */
const revealIO = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add('is-in');
        revealIO.unobserve(e.target);
      }
    }
  },
  { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
);
document.querySelectorAll('[data-reveal]').forEach((el) => revealIO.observe(el));
document.querySelectorAll('[data-split]').forEach((el) => {
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting) {
      el.classList.add('split-ready');
      io.disconnect();
    }
  });
  io.observe(el);
});

/* ---------- photos ---------- */
// Once the page has opened, the photos further down are fetched quietly, three at a time, so they are
// already there when the visitor reaches them.
if (!(navigator as any).connection?.saveData) {
  const early = () => {
    const wait = [...document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')].filter(
      (i) => !i.complete && i.getClientRects().length && !i.closest('.amen-list'), // the 3D gallery loads its own copies
    );
    const next = () => {
      const i = wait.shift();
      if (!i) return;
      if (i.complete && i.naturalWidth) return next();
      i.addEventListener('load', next, { once: true });
      i.addEventListener('error', next, { once: true });
      i.loading = 'eager';
    };
    next(); next(); next();
  };
  let begun = false;
  const idle = () => {
    if (begun) return;
    begun = true;
    'requestIdleCallback' in window ? requestIdleCallback(early, { timeout: 3000 }) : setTimeout(early, 800);
  };
  const opened = () => {
    const h = document.documentElement;
    if (h.classList.contains('intro') && !h.classList.contains('intro-done')) {
      addEventListener('gw:intro-done', idle, { once: true });
      setTimeout(idle, 9500); // opened by the safety timer instead (Base.astro): no event comes then
    } else idle();
  };
  whenSeen(() => {
    if (document.readyState === 'complete') opened();
    else addEventListener('load', opened, { once: true });
  });
}

/* ---------- next page ---------- */
// Chrome and Edge prepare a page while the pointer rests on its link (speculation rules in Base.astro).
// Safari and Firefox do not, so there the page is fetched on hover or touch and is waiting at the click:
// the browser may use that copy for a few seconds (middleware.ts).
if (!HTMLScriptElement.supports?.('speculationrules') && !(navigator as any).connection?.saveData) {
  const asked = new Set<string>();
  const ahead = (e: Event) => {
    const a = (e.target as Element).closest?.('a');
    if (!a || a.target || a.origin !== location.origin || a.pathname === location.pathname || /^\/(admin|api|media)(\/|$)/.test(a.pathname)) return;
    const url = a.pathname + a.search;
    if (asked.has(url)) return;
    asked.add(url);
    setTimeout(() => asked.delete(url), 10_000);
    fetch(url, { credentials: 'same-origin' }).catch(() => asked.delete(url));
  };
  document.addEventListener('pointerover', ahead, { passive: true });
  document.addEventListener('touchstart', ahead, { passive: true });
}

/* ---------- header ---------- */
const header = document.querySelector<HTMLElement>('[data-header]');
let lastY = 0;
const onScroll = () => {
  const y = window.scrollY;
  header?.classList.toggle('is-scrolled', y > 40);
  const menuOpen = header?.classList.contains('menu-open');
  header?.classList.toggle('is-hidden', !menuOpen && y > 400 && y > lastY + 2);
  if (y < lastY - 2) header?.classList.remove('is-hidden');
  lastY = y;
};
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* desktop dropdowns: hover + click + keyboard */
const menus = [...document.querySelectorAll<HTMLElement>('[data-menu]')];
const closeAll = (except?: HTMLElement) => {
  menus.forEach((m) => {
    if (m === except) return;
    m.classList.remove('is-open');
    m.querySelector('button')?.setAttribute('aria-expanded', 'false');
  });
  header?.classList.toggle('is-open-dd', !!except);
};
menus.forEach((m) => {
  const btn = m.querySelector('button')!;
  let timer: number | undefined;
  const open = () => {
    clearTimeout(timer);
    closeAll(m);
    m.classList.add('is-open');
    btn.setAttribute('aria-expanded', 'true');
  };
  const close = () => {
    timer = window.setTimeout(() => {
      m.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      if (!menus.some((x) => x.classList.contains('is-open'))) header?.classList.remove('is-open-dd');
    }, 140);
  };
  if (finePointer) {
    m.addEventListener('mouseenter', open);
    m.addEventListener('mouseleave', close);
  }
  btn.addEventListener('click', () => (m.classList.contains('is-open') ? close() : open()));
  m.addEventListener('focusout', (e) => {
    if (!m.contains(e.relatedTarget as Node)) close();
  });
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeAll();
    setMobile(false);
  }
});

/* mobile menu */
const toggle = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const mobile = document.querySelector<HTMLElement>('[data-mobile-menu]');
function setMobile(open: boolean) {
  if (!toggle || !mobile) return;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  mobile.classList.toggle('is-open', open);
  mobile.setAttribute('aria-hidden', String(!open));
  header?.classList.toggle('menu-open', open);
  document.documentElement.style.overflow = open ? 'hidden' : '';
  open ? getLenis()?.stop() : getLenis()?.start();
}
toggle?.addEventListener('click', () => setMobile(toggle.getAttribute('aria-expanded') !== 'true'));
desktop.addEventListener('change', () => setMobile(false));

/* ---------- counters ---------- */
const countIO = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target as HTMLElement;
      countIO.unobserve(el);
      const to = parseFloat(el.dataset.count || '0');
      const dec = parseInt(el.dataset.decimals || '0', 10);
      if (reduced) {
        el.textContent = to.toFixed(dec);
        continue;
      }
      const t0 = performance.now();
      const dur = 2200;
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / dur);
        el.textContent = (to * (1 - Math.pow(1 - p, 3))).toFixed(dec);
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  },
  { threshold: 0.6 },
);
document.querySelectorAll('[data-count]').forEach((el) => countIO.observe(el));

/* ---------- 3D tilt cards ---------- */
if (finePointer && !reduced) {
  document.querySelectorAll<HTMLElement>('[data-tilt]').forEach((card) => {
    const max = 7;
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`);
      card.style.setProperty('--mx', `${((x + 0.5) * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${((y + 0.5) * 100).toFixed(1)}%`);
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });
}

/* ---------- process stepper ---------- */
document.querySelectorAll<HTMLElement>('[data-stepper]').forEach((root) => {
  const steps = [...root.querySelectorAll<HTMLElement>('[data-step]')];
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-step-tab]')];
  const bar = root.querySelector<HTMLElement>('[data-step-bar]');
  const track = root.querySelector<HTMLElement>('[data-step-track]');
  const n = steps.length;
  let current = -1;
  const set = (i: number) => {
    if (i === current) return;
    current = i;
    steps.forEach((s, k) => s.classList.toggle('is-active', k === i));
    tabs.forEach((t, k) => {
      t.classList.toggle('is-active', k === i);
      t.classList.toggle('is-done', k < i);
      t.setAttribute('aria-selected', String(k === i));
    });
    if (bar) bar.style.transform = `scaleX(${(i + 1) / n})`;
  };
  set(0);

  // mobile: swipeable track updates the active dot
  track?.addEventListener(
    'scroll',
    () => {
      if (desktop.matches) return;
      const w = track.scrollWidth / n;
      set(Math.min(n - 1, Math.round(track.scrollLeft / w)));
    },
    { passive: true },
  );

  // desktop: ./motion pins the section and advances steps with scroll, and fills in `range`
  const stepper: Stepper = { pinEl: root.querySelector<HTMLElement>('[data-step-pin]') || root, n, set };
  steppers.push(stepper);

  tabs.forEach((t, k) =>
    t.addEventListener('click', () => {
      if (!desktop.matches && track) {
        track.scrollTo({ left: (track.scrollWidth / n) * k, behavior: reduced ? 'auto' : 'smooth' });
      } else if (stepper.range) {
        const { start, end } = stepper.range;
        const y = start + ((end - start) * (k + 0.5)) / n;
        const lenis = getLenis();
        lenis ? lenis.scrollTo(y) : window.scrollTo({ top: y });
      } else set(k);
    }),
  );
});

/* ---------- desktop motion (lazy) ---------- */
if (!reduced) {
  let motionLoaded = false;
  const loadMotion = () => {
    if (motionLoaded) return;
    motionLoaded = true;
    import('./motion').then((m) => m.initMotion(steppers));
  };
  if (desktop.matches) loadMotion();
  else desktop.addEventListener('change', (e) => e.matches && loadMotion());
}

/* ---------- forms (received by src/pages/api/enquiry.ts) ---------- */
document.querySelectorAll<HTMLFormElement>('form[data-form]').forEach((form) => {
  const status = form.querySelector<HTMLElement>('.form-status');
  const showError = (input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, msg: string) => {
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    const err = form.querySelector<HTMLElement>(`#${input.id}-err`);
    if (err) err.textContent = msg;
  };
  // first touch: count it, and load the robot check if the site uses one
  const turnstile = form.querySelector<HTMLElement>('[data-turnstile]');
  let widget: string | undefined;
  type Turnstile = { render(el: HTMLElement, o: object): string; reset(id: string): void };
  const ts = () => (window as unknown as { turnstile?: Turnstile }).turnstile;
  form.addEventListener('focusin', () => {
    track('form_start');
    if (!turnstile) return;
    const draw = () => { widget = ts()?.render(turnstile, { sitekey: turnstile.dataset.turnstile, appearance: 'interaction-only' }); };
    if (ts()) return draw();
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.onload = draw;
    document.head.append(s);
  }, { once: true });

  const say = (kind: 'ok' | 'err', text: string) => {
    if (!status) return;
    status.className = `form-status is-${kind}`;
    status.textContent = text;
    status.focus();
  };
  const FAILED = 'We could not send this just now. Please try again, or call or email us instead.';
  const post = async (url: string, init: RequestInit) => {
    const r = await fetch(url, init);
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body.error || ''), { errors: body.errors });
    return body;
  };
  // the CV goes first, in parts small enough for the host
  const uploadCv = async (f: File) => {
    const up = await post('/api/cv', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: f.name, size: f.size }) });
    for (let n = 0; n * up.part < f.size; n++) {
      if (f.size > up.part) say('ok', `Uploading your CV: ${Math.round((n * up.part * 100) / f.size)}%`);
      await post(`/api/cv/${up.id}?n=${n}`, { method: 'PUT', headers: { 'x-upload-token': up.token }, body: f.slice(n * up.part, (n + 1) * up.part) });
    }
    return { cvId: up.id, cvToken: up.token };
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    let ok = true;
    let first: HTMLElement | null = null;
    form.querySelectorAll<HTMLInputElement>('input, textarea, select').forEach((input) => {
      if (input.classList.contains('hp-input') || input.type === 'hidden') return;
      let msg = '';
      if (input.required && !input.value.trim() && input.type !== 'checkbox') msg = 'This field is required.';
      else if (input.type === 'checkbox' && input.required && !input.checked) msg = 'Please accept to continue.';
      else if (input.type === 'email' && input.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value)) msg = 'Enter a valid email address.';
      else if (input.type === 'tel' && input.value && input.value.replace(/\D/g, '').length < 10) msg = 'Enter a valid phone number.';
      else if (input.type === 'file' && input.files?.[0]) {
        const f = input.files[0];
        if (f.size > 5 * 1024 * 1024) msg = 'File must be 5 MB or smaller.';
        else if (!/\.(pdf|docx?)$/i.test(f.name)) msg = 'Upload a PDF or Word file.';
      }
      showError(input, msg);
      if (msg) {
        ok = false;
        first ??= input;
      }
    });
    const hp = form.querySelector<HTMLInputElement>('.hp-input');
    if (hp && hp.value) return; // bot
    if (!ok) {
      (first as HTMLElement | null)?.focus();
      if (status) {
        status.className = 'form-status is-err';
        status.textContent = 'Please check the highlighted fields.';
      }
      return;
    }
    const btn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    btn?.setAttribute('disabled', '');
    try {
      const data = new FormData(form);
      const cv = data.get('cv');
      data.delete('cv');
      const body = { ...Object.fromEntries(data), page: location.pathname, source: visitSource(), ...(cv instanceof File && cv.size ? await uploadCv(cv) : {}) };
      await post('/api/enquiry', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      trackLead(String(data.get('form')));
      form.reset();
      say('ok', form.dataset.success || 'Thank you. We have received your message and will be in touch.');
    } catch (err) {
      const { message, errors } = err as Error & { errors?: Record<string, string> };
      let bad: HTMLElement | undefined;
      for (const [name, msg] of Object.entries(errors ?? {})) {
        const input = form.querySelector<HTMLInputElement>(`[name="${name}"]:not([type="hidden"])`);
        if (input) { showError(input, msg); bad ??= input; }
      }
      // a TypeError is the browser saying the request never got there
      say('err', bad ? 'Please check the highlighted fields.' : err instanceof TypeError ? FAILED : message || FAILED);
      bad?.focus();
    } finally {
      btn?.removeAttribute('disabled');
      if (widget) ts()?.reset(widget);
    }
  });
});

/* ---------- cookie banner ---------- */
const cookie = document.querySelector<HTMLElement>('[data-cookie]');
const KEY = 'gg-consent';
if (cookie) {
  whenSeen(() => { cookie.hidden = !!localStorage.getItem(KEY); consent(localStorage.getItem(KEY)); });
  cookie.querySelectorAll<HTMLButtonElement>('[data-cookie-choice]').forEach((b) =>
    b.addEventListener('click', () => {
      localStorage.setItem(KEY, b.dataset.cookieChoice!);
      cookie.hidden = true;
      consent(b.dataset.cookieChoice!);
    }),
  );
  document.querySelectorAll('[data-cookie-open]').forEach((b) => b.addEventListener('click', () => (cookie.hidden = false)));
}
