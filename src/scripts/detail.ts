import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type Lenis from 'lenis';
import { stage } from './stage';

gsap.registerPlugin(ScrollTrigger, SplitText);

/* Detailing shared by every page: the persistent chrome, and the scroll-linked finishes
   (text that fills as it is read, counters, image wipes, films, tilts). */

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(pointer: fine)').matches;
type Dispose = () => void;

/* ------------------------------------------------------------------ */
/* Persistent chrome (header, footer): set up once                     */
/* ------------------------------------------------------------------ */
export function initChromeDetail(lenis: Lenis | null) {
  const root = document.documentElement;

  // Header hides while reading downwards and returns on the way up.
  const header = document.querySelector<HTMLElement>('.site-header');
  const menuButton = document.querySelector<HTMLButtonElement>('.menu-button');
  let lastY = stage.scroll;
  const onScroll = () => {
    const y = stage.scroll; // never scrollY here: this runs after styles change, and reading it would force a layout
    const menuOpen = menuButton?.getAttribute('aria-expanded') === 'true';
    const hide = !reduced && !menuOpen && y > 240 && y > lastY + 2 && !root.classList.contains('garage-mode');
    if (hide) header?.classList.add('is-tucked');
    else if (y < lastY - 2 || y <= 240) header?.classList.remove('is-tucked');
    lastY = y;
  };
  if (lenis) lenis.on('scroll', onScroll); else addEventListener('scroll', onScroll, { passive: true });
  header?.addEventListener('focusin', () => header.classList.remove('is-tucked'));
  // Reaching for the top of the window brings the header back.
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && e.clientY < 90) header?.classList.remove('is-tucked'); }, { passive: true });

  // Rolling labels: the word slides up and is replaced by its twin.
  document.querySelectorAll<HTMLElement>('.site-header .contact-pill, .footer-links a').forEach(link => {
    const textNode = [...link.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());
    if (!textNode || link.querySelector('.roll')) return;
    const text = textNode.textContent!.trim();
    const roll = document.createElement('span');
    roll.className = 'roll';
    const a = document.createElement('span'); a.textContent = text;
    const b = document.createElement('span'); b.textContent = text; b.setAttribute('aria-hidden', 'true');
    roll.append(a, b);
    textNode.replaceWith(roll, document.createTextNode(textNode.textContent!.endsWith(' ') ? ' ' : ''));
  });

  // Footer wordmark: letters rise as the footer arrives.
  const footerName = document.querySelector<HTMLElement>('.footer-name');
  if (footerName && !footerName.querySelector('.footer-letter')) {
    const textNode = [...footerName.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());
    if (textNode) {
      const word = document.createElement('span');
      word.className = 'footer-word';
      word.setAttribute('aria-label', textNode.textContent!.trim());
      [...textNode.textContent!.trim()].forEach(ch => {
        const letter = document.createElement('span');
        letter.className = 'footer-letter'; letter.textContent = ch; letter.setAttribute('aria-hidden', 'true');
        word.append(letter);
      });
      textNode.replaceWith(word);
      if (!reduced) {
        // The footer is revealed from behind the page, so its letters play as the page's end arrives.
        gsap.from(word.children, {
          yPercent: 105, duration: 1.4, ease: 'expo.out', stagger: .07,
          scrollTrigger: { trigger: '#swup', start: 'bottom 78%', toggleActions: 'play none none reset' },
        });
      }
    }
  }

  // The footer wordmark is sized so it spans the page margins exactly, mark included.
  if (footerName) {
    const fitName = () => {
      footerName.style.fontSize = '200px';
      const natural = [...footerName.children].reduce((sum, child) => sum + (child as HTMLElement).getBoundingClientRect().width + parseFloat(getComputedStyle(child).marginLeft || '0'), 0) || 1;
      const room = (footerName.parentElement?.clientWidth ?? innerWidth) - parseFloat(getComputedStyle(footerName.parentElement!).paddingLeft) * 2;
      footerName.style.fontSize = `${(200 * room / natural * .985).toFixed(2)}px`;
    };
    fitName();
    void document.fonts?.ready.then(fitName);
    addEventListener('resize', fitName);
  }

  // Live local time in Chennai, wherever a clock appears (hero, menu, footer).
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  const tick = () => {
    const now = new Date();
    document.querySelectorAll<HTMLTimeElement>('time[data-clock]').forEach(clock => { clock.textContent = format.format(now); clock.dateTime = now.toISOString(); });
  };
  tick();
  setInterval(tick, 20000);
  return tick;
}

/* ------------------------------------------------------------------ */
/* Per-page detail                                                     */
/* ------------------------------------------------------------------ */
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/·✳';

/** Section labels decode from random glyphs into their text, once, as they enter. */
function scramble(el: HTMLElement) {
  const final = el.textContent ?? '';
  const state = { p: 0 };
  return gsap.to(state, {
    p: 1, duration: Math.min(1.2, .35 + final.length * .03), ease: 'none',
    onUpdate: () => {
      const reveal = Math.floor(state.p * final.length);
      el.textContent = [...final].map((ch, i) => (i < reveal || ch === ' ' ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
    },
    onComplete: () => { el.textContent = final; },
  });
}

export function initPageDetail(scope: ParentNode = document): Dispose {
  if (reduced) return () => {};
  const disposers: Dispose[] = [];
  const triggers: ScrollTrigger[] = [];

  // 1. Scrambled section labels (only plain-text labels, so dynamic counters are untouched).
  scope.querySelectorAll<HTMLElement>('.section-index, .section-heading > .micro-label, .vision > .micro-label, .detail-heading > .micro-label, .work-index-head > .micro-label, .ai-statement > .micro-label')
    .forEach(el => {
      if (el.children.length) return;
      const text = el.textContent;
      el.setAttribute('aria-label', text ?? '');
      let tween: gsap.core.Tween | null = null;
      triggers.push(ScrollTrigger.create({ trigger: el, start: 'top 92%', once: true, onEnter: () => { tween = scramble(el); } }));
      disposers.push(() => { tween?.kill(); el.textContent = text; });
    });

  // 2. Text that fills in as it is read: each word brightens with the scroll.
  scope.querySelectorAll<HTMLElement>('[data-fill]').forEach(el => {
    const split = SplitText.create(el, {
      type: 'words', aria: 'auto', autoSplit: true,
      onSplit: self => gsap.fromTo(self.words, { opacity: .14 }, { opacity: 1, ease: 'none', stagger: .12, scrollTrigger: { trigger: el, start: 'top 84%', end: 'bottom 55%', scrub: .4 } }),
    });
    disposers.push(() => split.revert());
  });

  // 3. Figures count up from zero.
  scope.querySelectorAll<HTMLElement>('[data-count]').forEach(el => {
    const final = el.textContent;
    const counter = { value: 0 };
    const digits = (final ?? '').length;
    const tween = gsap.to(counter, {
      value: Number(el.dataset.count), duration: 1.6, ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 92%', once: true },
      onUpdate: () => { el.textContent = String(Math.round(counter.value)).padStart(digits, '0'); },
    });
    disposers.push(() => { tween.scrollTrigger?.kill(); tween.kill(); el.textContent = final; });
  });

  // 4. Image wipes: the frame opens from the bottom while the picture settles from a zoom.
  scope.querySelectorAll<HTMLElement>('.portrait-frame, .project-cover .project-art, .project-preview figure, .project-index-media .project-art').forEach(frame => {
    const img = frame.querySelector('img');
    const tl = gsap.timeline({ scrollTrigger: { trigger: frame, start: 'top 90%', once: true } })
      .fromTo(frame, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.inOut', clearProps: 'clipPath' });
    if (img && !frame.closest('.project-preview, .project-index-media')) tl.fromTo(img, { scale: 1.3 }, { scale: 1, duration: 1.8, ease: 'expo.out' }, 0);
    disposers.push(() => { tl.scrollTrigger?.kill(); tl.progress(1).kill(); });
  });

  // 5. The portrait drifts inside its frame.
  scope.querySelectorAll<HTMLElement>('.portrait-frame img').forEach(img => {
    const tween = gsap.fromTo(img, { yPercent: -5 }, { yPercent: 5, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
    disposers.push(() => { tween.scrollTrigger?.kill(); tween.kill(); });
  });

  // 6. (The "Make it felt" scene now has its own WebGL background, mounted in home.ts.)

  // 7. Project screenshots drift inside their browser frame.
  scope.querySelectorAll<HTMLElement>('.project-preview .preview-frame').forEach(frame => {
    const img = frame.querySelector('img');
    if (!img) return;
    const tween = gsap.fromTo(img, { yPercent: -6, scale: 1.12 }, { yPercent: 6, scale: 1.12, ease: 'none', scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: true } });
    disposers.push(() => { tween.scrollTrigger?.kill(); tween.revert(); });
  });

  // 8. Project films: they play while they are looked at, and rest otherwise.
  const films = [...scope.querySelectorAll<HTMLVideoElement>('video[data-src]')];
  const play = (video: HTMLVideoElement) => { if (!video.src) video.src = video.dataset.src!; void video.play().catch(() => {}); };
  films.forEach(video => video.addEventListener('playing', () => video.classList.add('is-playing'), { once: true }));
  const hoverCards = finePointer ? [...scope.querySelectorAll<HTMLElement>('.project-index-card')] : [];
  hoverCards.forEach(card => {
    const video = card.querySelector<HTMLVideoElement>('video[data-src]');
    if (!video) return;
    const enter = () => play(video), leave = () => video.pause();
    card.addEventListener('pointerenter', enter); card.addEventListener('pointerleave', leave);
    disposers.push(() => { card.removeEventListener('pointerenter', enter); card.removeEventListener('pointerleave', leave); });
  });
  const inView = films.filter(video => video.closest('[data-film-auto]') || (!finePointer && video.closest('.project-index-card')));
  if (inView.length) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      const video = entry.target as HTMLVideoElement;
      if (entry.isIntersecting) play(video); else video.pause();
    }), { threshold: .2 });
    inView.forEach(video => observer.observe(video));
    disposers.push(() => observer.disconnect());
  }
  disposers.push(() => films.forEach(video => video.pause()));

  // 9. Screens tilt towards the pointer.
  if (finePointer) {
    scope.querySelectorAll<HTMLElement>('[data-tilt]').forEach(card => {
      const rx = gsap.quickTo(card, 'rotationX', { duration: .7, ease: 'power3' });
      const ry = gsap.quickTo(card, 'rotationY', { duration: .7, ease: 'power3' });
      gsap.set(card, { transformPerspective: 1100 });
      const move = (e: PointerEvent) => {
        const r = card.getBoundingClientRect();
        ry(((e.clientX - r.left) / r.width - .5) * 8);
        rx(-((e.clientY - r.top) / r.height - .5) * 8);
      };
      const leave = () => { rx(0); ry(0); };
      card.addEventListener('pointermove', move);
      card.addEventListener('pointerleave', leave);
      disposers.push(() => { card.removeEventListener('pointermove', move); card.removeEventListener('pointerleave', leave); gsap.set(card, { clearProps: 'transform' }); });
    });
  }

  // 10. Index rows arrive one after another.
  scope.querySelectorAll<HTMLElement>('.project-index-info').forEach(info => {
    const tween = gsap.from(info.children, { y: 40, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: .07, scrollTrigger: { trigger: info, start: 'top 88%', once: true } });
    disposers.push(() => { tween.scrollTrigger?.kill(); tween.progress(1).kill(); });
  });

  // 11. Works index: each screen grows into place as it reaches the middle, its film drifting inside the frame.
  scope.querySelectorAll<HTMLElement>('.project-index-media').forEach(media => {
    const grow = gsap.fromTo(media, { scale: .86 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: media, start: 'top bottom', end: 'center 55%', scrub: .6 } });
    const inner = media.querySelectorAll('.art-screen > img, .art-screen > video');
    const drift = gsap.fromTo(inner, { yPercent: -5, scale: 1.1 }, { yPercent: 5, scale: 1.1, ease: 'none', scrollTrigger: { trigger: media, start: 'top bottom', end: 'bottom top', scrub: true } });
    disposers.push(() => { grow.scrollTrigger?.kill(); grow.revert(); drift.scrollTrigger?.kill(); drift.revert(); });
  });

  // 12. Case study: the cover settles back into the page as you read on, like a camera pulling away.
  scope.querySelectorAll<HTMLElement>('.project-cover .project-art').forEach(cover => {
    const pull = gsap.fromTo(cover, { scale: 1 }, { scale: .92, ease: 'none', transformOrigin: '50% 0%', scrollTrigger: { trigger: cover, start: 'top 20%', end: 'bottom top', scrub: true } });
    disposers.push(() => { pull.scrollTrigger?.kill(); pull.revert(); });
  });

  // 13. Big type answers scroll speed: headlines lean into a fast scroll and settle when it stops.
  const headlines = [...scope.querySelectorAll<HTMLElement>('.section-heading h2, .about-head h2, .contact-section h2, .vision-line, .detail-heading h1, .work-index-head h1, .capability h3, .next-project h2')];
  if (headlines.length) {
    const setters = headlines.map(el => gsap.quickSetter(el, 'skewY', 'deg'));
    let velocity = 0, skew = 0;
    const tracker = ScrollTrigger.create({ start: 0, end: 'max', onUpdate: self => { velocity = self.getVelocity(); } });
    const tick = () => {
      velocity *= .88;
      const next = skew + (gsap.utils.clamp(-3.2, 3.2, velocity / -900) - skew) * .12;
      if (Math.abs(next) < .002 && Math.abs(skew) < .002) return;
      skew = Math.abs(next) < .002 ? 0 : next;
      setters.forEach(set => set(skew));
    };
    gsap.ticker.add(tick);
    disposers.push(() => { gsap.ticker.remove(tick); tracker.kill(); gsap.set(headlines, { clearProps: 'skewY' }); });
  }

  return () => { triggers.forEach(t => t.kill()); disposers.forEach(fn => fn()); };
}
