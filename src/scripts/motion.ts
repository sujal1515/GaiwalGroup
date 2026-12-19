// Desktop-only motion: smooth scroll (Lenis), scroll-scrubbed parallax and the pinned process stepper.
// Loaded on demand by main.ts so phones never download or run GSAP.
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export type Stepper = {
  pinEl: HTMLElement;
  n: number;
  set: (i: number) => void;
  range?: { start: number; end: number };
};

export function initMotion(steppers: Stepper[]) {
  gsap.registerPlugin(ScrollTrigger);

  const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  (window as any).__lenis = lenis;

  document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((wrap) => {
    const img = wrap.querySelector('img');
    if (!img) return;
    gsap.fromTo(
      img,
      { yPercent: -6 },
      { yPercent: 6, ease: 'none', scrollTrigger: { trigger: wrap, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
  });

  const mm = gsap.matchMedia();
  steppers.forEach((s) => {
    mm.add('(min-width: 900px)', () => {
      const st = ScrollTrigger.create({
        trigger: s.pinEl,
        start: 'top top',
        end: () => `+=${window.innerHeight * (s.n * 0.55)}`,
        pin: true,
        anticipatePin: 1,
        onUpdate: (self) => s.set(Math.min(s.n - 1, Math.floor(self.progress * s.n * 0.999))),
        onRefresh: (self) => (s.range = { start: self.start, end: self.end }),
      });
      s.range = { start: st.start, end: st.end };
      return () => {
        st.kill();
        s.range = undefined;
      };
    });
  });

  if (document.readyState === 'complete') ScrollTrigger.refresh();
  else window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
}
