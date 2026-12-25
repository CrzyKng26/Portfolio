import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(pointer: fine)').matches;
type Dispose = () => void;

/* ------------------------------------------------------------------ */
/* Preloader + sound gate (first visit of a session only)              */
/* ------------------------------------------------------------------ */
/** `onEnter` fires on the click (start scrolling, start sound); `onReveal` fires as the shutters begin
 *  to lift, which is the moment the hero should make its entrance. */
export function initPreloader(onEnter: (withSound: boolean) => void, onReveal: () => void) {
  const root = document.documentElement;
  const loader = document.querySelector<HTMLElement>('[data-preloader]');
  if (!loader || root.classList.contains('preloaded')) {
    root.classList.add('preloaded', 'entered');
    onReveal();
    return;
  }
  const count = loader.querySelector<HTMLElement>('[data-preloader-count]')!;
  const counter = { value: 0 };
  const paint = () => {
    count.textContent = String(Math.round(counter.value)).padStart(3, '0');
    loader.style.setProperty('--p', (counter.value / 100).toFixed(3)); // fills the outlined wordmark
  };
  const ready = Promise.all([
    document.fonts?.ready ?? Promise.resolve(),
    document.readyState === 'complete' ? Promise.resolve() : new Promise(r => addEventListener('load', r, { once: true })),
  ]);
  // The counter eases towards 90 while assets load, then completes.
  const tween = gsap.to(counter, { value: 90, duration: reduced ? .2 : 1.8, ease: 'power2.out', onUpdate: paint });
  void ready.then(() => {
    tween.kill();
    gsap.to(counter, {
      value: 100, duration: reduced ? .1 : .6, ease: 'power3.out', onUpdate: paint,
      onComplete: () => {
        loader.classList.add('is-ready');
        loader.querySelector<HTMLButtonElement>('[data-enter-quiet]')?.focus({ preventScroll: true });
      },
    });
  });

  const enter = (withSound: boolean) => {
    try { sessionStorage.setItem('kannan:entered', '1'); } catch { /* private mode */ }
    loader.classList.add('is-leaving');
    onEnter(withSound);
    const done = () => { root.classList.add('preloaded'); loader.remove(); };
    root.classList.add('entered');
    if (reduced) { onReveal(); done(); return; }
    gsap.timeline({ onComplete: done })
      .to(loader.querySelector('.preloader-inner'), { opacity: 0, y: -26, duration: .45, ease: 'power2.in' })
      .add(onReveal, '-=.1')
      .to(loader.querySelectorAll('.preloader-panels span'), { yPercent: -101, duration: 1.05, ease: 'expo.inOut', stagger: .07 }, '-=.1');
  };
  loader.querySelector('[data-enter-sound]')?.addEventListener('click', () => enter(true), { once: true });
  loader.querySelector('[data-enter-quiet]')?.addEventListener('click', () => enter(false), { once: true });
}

/* ------------------------------------------------------------------ */
/* Cursor: global and persistent across Swup visits                    */
/* ------------------------------------------------------------------ */
export function initCursor() {
  const cursor = document.querySelector<HTMLElement>('.cursor');
  if (!cursor || !finePointer || reduced) return;
  document.documentElement.classList.add('has-cursor');
  cursor.classList.add('is-hidden'); // until the pointer first moves
  const dot = cursor.querySelector<HTMLElement>('.cursor-dot')!;
  const ring = cursor.querySelector<HTMLElement>('.cursor-ring')!;
  const label = cursor.querySelector<HTMLElement>('[data-cursor-label]')!;
  const dotX = gsap.quickTo(dot, 'x', { duration: .08, ease: 'power3' });
  const dotY = gsap.quickTo(dot, 'y', { duration: .08, ease: 'power3' });
  const ringX = gsap.quickTo(ring, 'x', { duration: .45, ease: 'power3' });
  const ringY = gsap.quickTo(ring, 'y', { duration: .45, ease: 'power3' });
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    dotX(e.clientX); dotY(e.clientY); ringX(e.clientX); ringY(e.clientY);
    cursor.classList.remove('is-hidden');
  }, { passive: true });
  document.addEventListener('pointerleave', () => cursor.classList.add('is-hidden'));
  addEventListener('pointerdown', () => cursor.classList.add('is-down'));
  addEventListener('pointerup', () => cursor.classList.remove('is-down'));
  document.addEventListener('pointerover', e => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-cursor], a, button, [role="button"]');
    const text = target?.closest<HTMLElement>('[data-cursor]')?.dataset.cursor ?? '';
    cursor.classList.toggle('is-hover', Boolean(target));
    cursor.classList.toggle('has-label', Boolean(text));
    if (text) label.textContent = text;
  });
}

/* ------------------------------------------------------------------ */
/* Per-page effects. Each returns a disposer for Swup page swaps.      */
/* ------------------------------------------------------------------ */
export function initMagnetic(scope: ParentNode = document): Dispose {
  if (!finePointer || reduced) return () => {};
  const disposers: Dispose[] = [];
  scope.querySelectorAll<HTMLElement>('[data-magnetic]').forEach(el => {
    const x = gsap.quickTo(el, 'x', { duration: .6, ease: 'elastic.out(1, .4)' });
    const y = gsap.quickTo(el, 'y', { duration: .6, ease: 'elastic.out(1, .4)' });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - (r.left + r.width / 2)) * .35);
      y((e.clientY - (r.top + r.height / 2)) * .35);
    };
    const leave = () => { x(0); y(0); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    disposers.push(() => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); gsap.set(el, { x: 0, y: 0 }); });
  });
  return () => disposers.forEach(fn => fn());
}

export function initSplitReveals(scope: ParentNode = document): Dispose {
  const targets = [...scope.querySelectorAll<HTMLElement>('[data-split]')];
  if (reduced || !targets.length) return () => {};
  const splits: SplitText[] = [];
  targets.forEach(el => {
    // Lines are masked so each one rises out of its own baseline.
    // data-split="lines" moves whole lines (body copy); the default moves words (headings).
    // autoSplit re-splits when the width or fonts change, so lines never keep a stale desktop wrap;
    // returning the tween from onSplit lets SplitText carry its progress across re-splits.
    const byLine = el.dataset.split === 'lines';
    splits.push(SplitText.create(el, {
      type: byLine ? 'lines' : 'lines,words', linesClass: 'split-line', wordsClass: 'split-word', mask: 'lines', aria: 'auto', autoSplit: true,
      onSplit: self => gsap.from(byLine ? self.lines : self.words, {
        yPercent: byLine ? 100 : 118, rotate: byLine ? 0 : 5, duration: byLine ? 1.3 : 1.3, ease: 'expo.out', stagger: byLine ? .09 : .045,
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      }),
    }));
  });
  return () => splits.forEach(s => s.revert());
}

export function initVelocityMarquee(lenis: Lenis | null, scope: ParentNode = document): Dispose {
  const track = scope.querySelector<HTMLElement>('.velocity-track');
  if (!track || reduced) return () => {};
  const copy = track.firstElementChild as HTMLElement;
  let x = 0, skew = 0, width = 1, onScreen = true;
  // The copy's width is measured when it changes, never inside the frame loop (that read forced a layout every frame).
  const sizer = new ResizeObserver(([entry]) => { width = entry.contentRect.width || copy.offsetWidth || 1; });
  sizer.observe(copy);
  const view = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; });
  view.observe(track.parentElement ?? track);
  const setX = gsap.quickSetter(track, 'x', 'px');
  const setSkew = gsap.quickSetter(track, 'skewX', 'deg');
  const tick = (_t: number, delta: number) => {
    if (!onScreen) return;
    const velocity = lenis ? lenis.velocity : 0;
    x -= (0.7 + Math.min(Math.abs(velocity), 60) * .4) * (delta / 16.7) * (velocity < 0 ? -1 : 1);
    x = ((x % width) - width) % width;
    skew += (gsap.utils.clamp(-10, 10, -velocity * .3) - skew) * .1;
    setX(x); setSkew(skew);
  };
  gsap.ticker.add(tick);
  return () => { gsap.ticker.remove(tick); sizer.disconnect(); view.disconnect(); };
}

export function initScrollProgress(): Dispose {
  const bar = document.querySelector<HTMLElement>('.scroll-progress span');
  if (!bar) return () => {};
  const set = gsap.quickSetter(bar, 'scaleX');
  const trigger = ScrollTrigger.create({ start: 0, end: 'max', onUpdate: self => set(self.progress), onRefresh: self => set(self.progress) });
  return () => trigger.kill();
}
