import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type Lenis from 'lenis';
import { projects } from '../data/portfolio';
import { stage } from './stage';
import { createGrainient } from './backgrounds/grainient';

gsap.registerPlugin(ScrollTrigger, SplitText);

/* Home choreography: the kinetic hero wordmark, the works reel, the sideways experience track,
   the holographic credential cards and the chapter rail. Everything here is undone by the
   function initHome returns, so Swup can swap pages cleanly. */

type Dispose = () => void;
type Context = { lenis: Lenis | null; reduced: boolean; entered: Promise<void> };
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const finePointer = matchMedia('(pointer: fine)').matches;

export function initHome({ lenis, reduced, entered }: Context): Dispose {
  const disposers: Dispose[] = [];
  let disposed = false;
  const root = document.documentElement;
  stage.hero = 0;
  stage.intro = reduced ? 1 : 0;

  /* ---------------------------------------------------------------- */
  /* Hero: a variable-font wordmark that breathes, follows the pointer */
  /* and stretches apart as the page scrolls                           */
  /* ---------------------------------------------------------------- */
  function hero() {
    const section = document.querySelector<HTMLElement>('.hero');
    const stageEl = section?.querySelector<HTMLElement>('.hero-stage');
    const wordmark = section?.querySelector<HTMLElement>('.hero-wordmark');
    if (!section || !stageEl || !wordmark) return;
    const letters = [...wordmark.querySelectorAll<HTMLElement>('.hero-letter')];
    const BASE = { weight: 560, width: 100 };
    const type = { intro: reduced ? 1 : 0, stretch: 0 };
    const current = letters.map(() => ({ weight: reduced ? BASE.weight : 100, width: reduced ? BASE.width : 62 }));
    let centers: number[] = [];
    let wordMid = innerHeight * .8, wordWidth = innerWidth;
    const written = letters.map(() => ({ weight: -1, width: -1 }));
    const setLetter = (el: HTMLElement, weight: number, width: number) => { el.style.fontVariationSettings = `'wght' ${weight.toFixed(0)}, 'wdth' ${width.toFixed(1)}`; };

    // Size the word so that, at rest, it spans the page margins exactly.
    const fit = () => {
      letters.forEach(letter => setLetter(letter, BASE.weight, BASE.width));
      wordmark.style.fontSize = '200px';
      const natural = letters.reduce((sum, letter) => sum + letter.getBoundingClientRect().width, 0) || 1;
      const pad = parseFloat(getComputedStyle(stageEl).paddingLeft) || 0;
      const size = Math.min(200 * (stageEl.clientWidth - pad * 2) / natural, innerHeight * .4);
      wordmark.style.fontSize = `${size.toFixed(2)}px`;
      centers = letters.map(letter => letter.offsetLeft + letter.offsetWidth / 2);
      // Measured here, on fit, not every frame: the stage is sticky, so the word does not move while it is in view.
      const box = wordmark.getBoundingClientRect();
      wordMid = box.top + box.height / 2; wordWidth = box.width;
      letters.forEach((letter, i) => setLetter(letter, current[i].weight, current[i].width));
    };
    fit();
    void document.fonts?.ready.then(() => { if (!disposed) fit(); });
    ScrollTrigger.addEventListener('refreshInit', fit);
    disposers.push(() => ScrollTrigger.removeEventListener('refreshInit', fit));

    const enter = () => {
      if (disposed) return;
      root.classList.add('hero-in');
      if (reduced) return;
      const intro = gsap.timeline()
        .fromTo(letters, { yPercent: 112 }, { yPercent: 0, duration: 1.5, ease: 'expo.out', stagger: .07 }, .1)
        .to(type, { intro: 1, duration: 2.3, ease: 'power3.out' }, .1)
        .to(stage, { intro: 1, duration: 2.6, ease: 'expo.out' }, 0)
        .from('.hero-meta > div, .hero-tagline > span, .hero-lede > span, .hero-foot > *', { y: 28, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: .06 }, .55);
      disposers.push(() => intro.kill());
    };
    void entered.then(enter);
    if (reduced) return;

    // Pointer proximity fattens and widens the nearest letters; the rest give way. With no pointer, a slow wave runs through the word.
    let px = 0, py = 0, inside = false, active = true;
    const onMove = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; px = e.clientX; py = e.clientY; inside = true; };
    const onLeave = () => { inside = false; };
    addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    const observer = new IntersectionObserver(([entry]) => { active = entry.isIntersecting; });
    observer.observe(stageEl);
    const tick = (time: number) => {
      if (!active) return;
      const near = inside ? clamp01(1 - Math.abs(py - wordMid) / (innerHeight * .55)) : 0;
      letters.forEach((letter, i) => {
        const dx = (px - centers[i]) / Math.max(wordWidth * .2, 1);
        const pull = near * (Math.exp(-dx * dx) * 1.2 - .2);
        const wave = (1 - near) * .16 * Math.sin(time * .9 - i * .8);
        const shift = pull + wave;
        const weight = 100 + (BASE.weight + shift * 330 + type.stretch * 300 - 100) * type.intro;
        const width = 62 + (BASE.width + shift * 24 + type.stretch * 25 - 62) * type.intro;
        const now = current[i];
        now.weight += (Math.min(900, Math.max(100, weight)) - now.weight) * .14;
        now.width += (Math.min(125, Math.max(62, width)) - now.width) * .14;
        // A new variation re-lays out the word, so skip changes too small to see.
        const shown = written[i];
        if (Math.abs(shown.weight - now.weight) < .6 && Math.abs(shown.width - now.width) < .06) return;
        shown.weight = now.weight; shown.width = now.width;
        setLetter(letter, now.weight, now.width);
      });
    };
    gsap.ticker.add(tick);
    disposers.push(() => { gsap.ticker.remove(tick); observer.disconnect(); removeEventListener('pointermove', onMove); document.removeEventListener('pointerleave', onLeave); });

    // Scroll: the word stretches and its letters leave to either side, while the works sheet rises over the stage.
    const travel = () => section.offsetHeight - stageEl.offsetHeight;
    const timeline = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: section, start: 'top top', end: () => `+=${travel()}`, scrub: .4, invalidateOnRefresh: true } })
      .to(stage, { hero: 1, duration: 1 }, 0)
      .to(type, { stretch: 1, duration: .5, ease: 'power1.in' }, 0)
      .to(letters, { x: (i: number) => (i - (letters.length - 1) / 2) * innerWidth * .2, duration: .6, ease: 'power2.in' }, .04)
      .to('.hero-meta, .hero-tagline, .hero-lede, .hero-foot', { autoAlpha: 0, y: -30, duration: .16, stagger: .01 }, .03)
      .fromTo(stageEl, { '--dim': 0 }, { '--dim': .6, duration: .4, immediateRender: false }, .55);
    disposers.push(() => { timeline.scrollTrigger?.kill(); timeline.kill(); });
  }

  /* ---------------------------------------------------------------- */
  /* Works: project screens ride a drum that turns with the scroll     */
  /* ---------------------------------------------------------------- */
  function works() {
    const section = document.querySelector<HTMLElement>('.works');
    const cards = [...document.querySelectorAll<HTMLAnchorElement>('.gallery-card')];
    if (!section || !cards.length || reduced) return;
    const stageEl = section.querySelector<HTMLElement>('.works-stage')!;
    const title = section.querySelector<HTMLElement>('[data-work-title]')!;
    const number = section.querySelector<HTMLElement>('[data-work-number]')!;
    const meta = section.querySelector<HTMLElement>('[data-work-meta]')!;
    const description = section.querySelector<HTMLElement>('[data-work-description]')!;
    const tags = section.querySelector<HTMLElement>('[data-work-tags]')!;
    const link = section.querySelector<HTMLAnchorElement>('[data-work-link]')!;
    const side = section.querySelector<HTMLElement>('.work-side')!;
    const ticks = [...section.querySelectorAll<HTMLElement>('.work-ticks i')];
    const previous = section.querySelector<HTMLButtonElement>('[data-gallery-prev]')!;
    const next = section.querySelector<HTMLButtonElement>('[data-gallery-next]')!;
    const films = cards.map(card => card.querySelector<HTMLVideoElement>('video[data-src]'));
    const last = projects.length - 1;
    const arrival = { value: 0 };
    let progress = 0, active = -1, inView = false, lean = 0;
    let titleSplit: SplitText | null = null;

    // Only the screen in front plays its film, and only while the reel is on screen.
    const film = () => films.forEach((video, i) => {
      if (!video) return;
      if (i === active && inView) { if (!video.src) video.src = video.dataset.src!; void video.play().catch(() => {}); }
      else video.pause();
    });
    const observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; film(); });
    observer.observe(section);

    const cardState = cards.map(() => ({ z: '', reachable: null as boolean | null }));
    const layout = (raw: number) => {
      progress = raw;
      const sideways = innerWidth < 760; // narrow screens turn the drum on its side so the caption can sit below
      const radius = sideways ? innerWidth * 1.35 : Math.max(innerHeight * 1.02, 760);
      const step = sideways ? 30 : 34;
      cards.forEach((card, i) => {
        const delta = i - raw, distance = Math.abs(delta);
        // Arrival is staggered so the screens roll into place as the sheet rises.
        const arrived = clamp01((arrival.value - i * .05) / (1 - i * .05));
        const depth = 1 - Math.pow(1 - arrived, 3);
        const angle = delta * step + (1 - depth) * 34;
        const turn = sideways ? `rotateY(${angle.toFixed(3)}deg)` : `rotateX(${(-angle).toFixed(3)}deg)`;
        // Scroll speed leans the screens and shrinks them a touch, so a fast flick feels like momentum.
        const rush = Math.abs(lean);
        const bend = sideways ? `skewX(${(lean * -3.5).toFixed(3)}deg)` : `skewY(${(lean * 2.4).toFixed(3)}deg)`;
        card.style.transform = `translate3d(0,0,${-radius}px) ${turn} translate3d(0,0,${radius}px) ${bend} scale(${((1 - Math.min(distance, 1) * .05) * (1 - rush * .06)).toFixed(4)})`;
        card.style.opacity = (clamp01(1.12 - distance * .74) * depth).toFixed(3);
        // Stacking and focus only change at a few points; writing them every frame invalidated style for nothing.
        const state = cardState[i];
        const z = String(10 - Math.round(distance * 2));
        if (z !== state.z) { state.z = z; card.style.zIndex = z; }
        const reachable = distance < .5 && depth > .8;
        if (reachable !== state.reachable) {
          state.reachable = reachable;
          card.style.pointerEvents = reachable ? 'auto' : 'none';
          card.tabIndex = reachable ? 0 : -1;
          card.setAttribute('aria-hidden', String(!reachable));
        }
      });
      const index = Math.max(0, Math.min(last, Math.round(raw)));
      if (index === active) return;
      const initial = active < 0;
      active = index;
      const project = projects[index];
      number.textContent = String(index + 1).padStart(2, '0');
      meta.textContent = `${project.year} / ${project.category}`;
      description.textContent = project.focus;
      link.href = `/work/${project.slug}/`;
      tags.replaceChildren(...project.tags.map(tag => { const span = document.createElement('span'); span.textContent = tag; return span; }));
      ticks.forEach((tick, i) => tick.classList.toggle('active', i === index));
      previous.disabled = index === 0;
      next.disabled = index === last;
      stageEl.style.setProperty('--project-color', project.color);
      titleSplit?.revert();
      titleSplit = null;
      title.textContent = project.title;
      film();
      if (initial) return;
      titleSplit = SplitText.create(title, { type: 'chars', mask: 'chars' });
      gsap.from(titleSplit.chars, { yPercent: 112, duration: .85, ease: 'expo.out', stagger: .02, onComplete: () => { titleSplit?.revert(); titleSplit = null; } });
      gsap.fromTo([...side.children], { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .6, ease: 'power3.out', stagger: .05, overwrite: true });
    };

    const at = (self: ScrollTrigger) => layout(self.progress * last);
    const trigger = ScrollTrigger.create({ trigger: section, start: 'top top', end: () => `+=${section.offsetHeight - innerHeight}`, onUpdate: at, onRefresh: at, invalidateOnRefresh: true });
    const entrance = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: section, start: 'top 85%', end: 'top top', scrub: .35, invalidateOnRefresh: true } })
      .to(arrival, { value: 1, duration: 1, onUpdate: () => layout(progress) }, 0);
    layout(trigger.progress * last);

    const go = (direction: number) => {
      const index = Math.max(0, Math.min(last, Math.round(progress) + direction));
      const target = trigger.start + (trigger.end - trigger.start) * index / Math.max(last, 1);
      if (lenis) lenis.scrollTo(target, { duration: 1.1 }); else scrollTo({ top: target, behavior: 'smooth' });
    };
    const back = () => go(-1), forward = () => go(1);
    previous.addEventListener('click', back);
    next.addEventListener('click', forward);

    // Momentum: the lean follows scroll velocity and settles back when the page stops.
    let velocity = 0;
    const velocityTrigger = ScrollTrigger.create({ trigger: section, start: 'top bottom', end: 'bottom top', onUpdate: self => { velocity = self.getVelocity(); } });
    const tick = () => {
      if (!inView) return;
      velocity *= .9;
      const target = gsap.utils.clamp(-1, 1, velocity / 2600);
      const next = lean + (target - lean) * .14;
      if (Math.abs(next - lean) < .0005 && Math.abs(next) < .001) { if (lean) { lean = 0; layout(progress); } return; }
      lean = next;
      layout(progress);
    };
    gsap.ticker.add(tick);

    // No automatic snapping: with smooth scrolling it moved the page a second time, on its own, after the
    // visitor had stopped, which read as a glitch. The arrows and keyboard still land exactly on a project.
    disposers.push(() => {
      gsap.ticker.remove(tick); velocityTrigger.kill();
      observer.disconnect(); films.forEach(video => video?.pause());
      trigger.kill(); entrance.scrollTrigger?.kill(); entrance.kill(); titleSplit?.revert();
      previous.removeEventListener('click', back); next.removeEventListener('click', forward);
    });
  }

  /* ---------------------------------------------------------------- */
  /* Experience: the paper sheet pins and its cards travel sideways    */
  /* ---------------------------------------------------------------- */
  function experience() {
    const section = document.querySelector<HTMLElement>('.experience');
    const track = section?.querySelector<HTMLElement>('.experience-track');
    if (!section || !track || reduced) return;
    const media = gsap.matchMedia();
    media.add('(min-width: 901px)', () => {
      let travel = 0;
      const measure = () => { travel = Math.max(0, track.scrollWidth - innerWidth); section.style.setProperty('--travel', `${travel}px`); };
      measure();
      ScrollTrigger.addEventListener('refreshInit', measure);
      // The horizontal move must stay linear: the cards' own triggers below read their position from it.
      const travelTween = gsap.to(track, {
        x: () => -travel, ease: 'none',
        scrollTrigger: { trigger: section, start: 'top top', end: () => `+=${travel}`, scrub: .5, invalidateOnRefresh: true, onUpdate: self => section.style.setProperty('--progress', self.progress.toFixed(4)) },
      });
      gsap.from(track.children, { y: 90, autoAlpha: 0, duration: 1.2, ease: 'expo.out', stagger: .09, scrollTrigger: { trigger: section, start: 'top 45%', once: true } });
      // Each card swings in from the right edge and settles as it crosses the window; its big number drifts behind.
      track.querySelectorAll<HTMLElement>('.experience-card').forEach(card => {
        gsap.fromTo(card, { rotation: 4, yPercent: 6 }, { rotation: -2.5, yPercent: -3, ease: 'none', scrollTrigger: { trigger: card, containerAnimation: travelTween, start: 'left right', end: 'right left', scrub: true } });
        const num = card.querySelector('.experience-num');
        if (num) gsap.fromTo(num, { xPercent: 40 }, { xPercent: -30, ease: 'none', scrollTrigger: { trigger: card, containerAnimation: travelTween, start: 'left right', end: 'right left', scrub: true } });
      });
      const end = track.querySelector('.experience-end p');
      if (end) gsap.fromTo(end, { xPercent: 30, autoAlpha: .2 }, { xPercent: 0, autoAlpha: 1, ease: 'none', scrollTrigger: { trigger: end, containerAnimation: travelTween, start: 'left right', end: 'center center', scrub: true } });
      return () => { ScrollTrigger.removeEventListener('refreshInit', measure); section.style.removeProperty('--travel'); section.style.removeProperty('--progress'); };
    });
    media.add('(max-width: 900px)', () => {
      gsap.utils.toArray<HTMLElement>('.experience-card').forEach(card => gsap.from(card, { y: 50, autoAlpha: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: card, start: 'top 90%', once: true } }));
    });
    disposers.push(() => media.revert());
  }

  /* ---------------------------------------------------------------- */
  /* Credentials: featured cards tilt and their foil follows the light */
  /* ---------------------------------------------------------------- */
  function credentials() {
    if (reduced || !finePointer) return;
    document.querySelectorAll<HTMLElement>('[data-holo]').forEach(card => {
      const rotateX = gsap.quickTo(card, 'rotationX', { duration: .7, ease: 'power3' });
      const rotateY = gsap.quickTo(card, 'rotationY', { duration: .7, ease: 'power3' });
      gsap.set(card, { transformPerspective: 1100 });
      const move = (e: PointerEvent) => {
        const rect = card.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width, y = (e.clientY - rect.top) / rect.height;
        card.style.setProperty('--mx', x.toFixed(3));
        card.style.setProperty('--my', y.toFixed(3));
        rotateY((x - .5) * 12);
        rotateX(-(y - .5) * 10);
      };
      const leave = () => { rotateX(0); rotateY(0); };
      card.addEventListener('pointermove', move);
      card.addEventListener('pointerleave', leave);
      disposers.push(() => { card.removeEventListener('pointermove', move); card.removeEventListener('pointerleave', leave); });
    });
  }

  /* ---------------------------------------------------------------- */
  /* Chapter rail: marks the section in view                           */
  /* ---------------------------------------------------------------- */
  function chapters() {
    const links = document.querySelectorAll<HTMLAnchorElement>('[data-chapter]');
    if (!links.length) return;
    const status = document.querySelector<HTMLElement>('[data-header-status]');
    const names: Record<string, string> = { top: `Portfolio · ${new Date().getFullYear()}`, works: '01 — Selected works', about: '02 — About', experience: '03 — Experience', credentials: '04 — Credentials', capabilities: '05 — Capabilities', contact: '06 — Contact' };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (status && names[entry.target.id]) status.textContent = names[entry.target.id];
        links.forEach(link => {
          const current = link.dataset.chapter === entry.target.id;
          link.classList.toggle('active', current);
          if (current) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
        });
      }
    }, { rootMargin: '-20% 0px -65% 0px' });
    document.querySelectorAll('section[id]').forEach(el => observer.observe(el));
    disposers.push(() => observer.disconnect());
  }

  /* ---------------------------------------------------------------- */
  /* Depth: each scene tucks back as the next sheet slides over it     */
  /* ---------------------------------------------------------------- */
  function depth() {
    if (reduced) return;
    const pairs: Array<[string, string]> = [['.vision', '.experience'], ['.experience-pin', '.credentials']];
    pairs.forEach(([under, over]) => {
      const below = document.querySelector<HTMLElement>(under);
      const next = document.querySelector<HTMLElement>(over);
      if (!below || !next) return;
      const tween = gsap.fromTo(below, { scale: 1, autoAlpha: 1 }, {
        scale: .93, autoAlpha: .45, ease: 'none', transformOrigin: '50% 0%', immediateRender: false,
        scrollTrigger: { trigger: next, start: 'top bottom', end: 'top top', scrub: true },
      });
      disposers.push(() => { tween.scrollTrigger?.kill(); tween.revert(); });
    });
  }

  /* ---------------------------------------------------------------- */
  /* "Make it felt": a Grainient field the pointer can stir           */
  /* ---------------------------------------------------------------- */
  function felt() {
    const scene = document.querySelector<HTMLElement>('.vision');
    if (!scene || reduced) return; // the static gradient behind it stays
    const field = createGrainient(scene, {
      colors: ['#05040c', '#120f36', '#2a2286', '#5a4be0', '#8f8cff', '#68cfff'],
      type: 'linear', angle: 62, bands: 1, speed: .9, flow: .9, scale: 1.1, softness: .9, silk: .45,
      grainAmount: .09, grainSize: 1.25, contrast: 1.05, saturation: 1.05, variation: 2, stir: 1.1,
    });
    if (!field) return;
    scene.classList.add('has-field');
    disposers.push(() => { field.dispose(); scene.classList.remove('has-field'); });
  }

  hero();
  works();
  felt();
  experience();
  credentials();
  chapters();
  depth();
  return () => { disposed = true; disposers.forEach(fn => fn()); };
}
