import Swup from 'swup';
import SwupHeadPlugin from '@swup/head-plugin';
import SwupA11yPlugin from '@swup/a11y-plugin';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initPreloader, initCursor, initMagnetic, initSplitReveals, initVelocityMarquee, initScrollProgress } from './motion';
import { initChromeDetail, initPageDetail } from './detail';
import { initHome } from './home';
import { initBooking, initBookBar } from './booking';
import { createSound } from './sound';
import { stage } from './stage';

gsap.registerPlugin(ScrollTrigger);
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lenis = reduced ? null : new Lenis({ duration: 1.15 });
gsap.ticker.add(time => lenis?.raf(time * 1000));
// One place keeps the scroll position, so the rest of a frame never has to ask the browser for it
// (reading window.scrollY after a style change forces a layout).
lenis?.on('scroll', (instance: Lenis) => { stage.scroll = instance.scroll; ScrollTrigger.update(); });
if (!lenis) addEventListener('scroll', () => { stage.scroll = scrollY; }, { passive: true });
const swup = new Swup({ containers: ['#swup'], plugins: [new SwupHeadPlugin(), new SwupA11yPlugin()] });
// A single scroll owner keeps Swup's anchor jumps and Lenis in sync.
if (lenis) {
  swup.hooks.replace('scroll:top', () => { lenis.resize(); lenis.scrollTo(0, { immediate: true, force: true }); return true; });
  swup.hooks.replace('scroll:anchor', (visit, { hash }) => {
    const target = swup.getAnchorElement(hash);
    if (!(target instanceof HTMLElement)) return false;
    lenis.resize();
    lenis.scrollTo(target, { immediate: visit.from.url !== visit.to.url, force: true });
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* Sound                                                               */
/* ------------------------------------------------------------------ */
const sound = createSound(document.querySelector<HTMLButtonElement>('.sound-button')!);
let hovered: Element | null = null;
document.addEventListener('pointerover', event => {
  if (event.pointerType !== 'mouse') return;
  const target = (event.target as Element).closest?.('a, button') ?? null;
  if (target && target !== hovered) sound.cue('tick');
  hovered = target;
});

/* ------------------------------------------------------------------ */
/* Full-screen menu                                                    */
/* ------------------------------------------------------------------ */
const menuButton = document.querySelector<HTMLButtonElement>('.menu-button')!;
const menuLabel = menuButton.querySelector<HTMLElement>('.menu-label')!;
const menu = document.querySelector<HTMLElement>('#site-menu')!;
let menuMotion: gsap.core.Timeline | null = null;
const menuOpen = () => menuButton.getAttribute('aria-expanded') === 'true';
function setMenu(open: boolean) {
  if (menuOpen() === open) return;
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  menuLabel.textContent = open ? 'Close' : 'Menu';
  root.classList.toggle('menu-open', open);
  menuMotion?.kill();
  if (open) {
    menu.hidden = false;
    lenis?.stop();
    document.querySelector('.site-header')?.classList.remove('is-tucked');
    sound.cue('whoosh');
    if (reduced) return;
    menuMotion = gsap.timeline()
      .fromTo(menu, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: .9, ease: 'expo.inOut' })
      .fromTo(menu.querySelectorAll('.site-menu-links a > span'), { yPercent: 118, rotate: 5 }, { yPercent: 0, rotate: 0, duration: 1.05, ease: 'expo.out', stagger: .055 }, .28)
      .fromTo(menu.querySelectorAll('.site-menu-aside > div'), { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .8, ease: 'expo.out', stagger: .06 }, .5);
    return;
  }
  lenis?.start();
  if (reduced) { menu.hidden = true; return; }
  menuMotion = gsap.timeline({ onComplete: () => { menu.hidden = true; } })
    .to(menu, { clipPath: 'inset(0 0 100% 0)', duration: .6, ease: 'expo.inOut' });
}
menuButton.setAttribute('aria-label', 'Open menu');
menuButton.addEventListener('click', () => setMenu(!menuOpen()));
menu.addEventListener('click', event => { if ((event.target as HTMLElement).closest('a')) setMenu(false); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && menuOpen()) { setMenu(false); menuButton.focus(); } });

/* ------------------------------------------------------------------ */
/* Footer reveal: the page lifts away to show the footer underneath    */
/* ------------------------------------------------------------------ */
const footer = document.querySelector<HTMLElement>('.site-footer')!;
let footerHeight = -1;
function measureFooter() {
  const height = footer.offsetHeight;
  const reveal = !reduced && height > 0 && height < innerHeight * .92;
  if (height === footerHeight && root.classList.contains('footer-reveal') === reveal) return;
  footerHeight = height;
  root.style.setProperty('--footer-h', `${height}px`);
  root.classList.toggle('footer-reveal', reveal);
  lenis?.resize();
  ScrollTrigger.refresh();
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */
let cleanupPage = () => {};
let markEntered: () => void = () => {};
const entered = new Promise<void>(resolve => { markEntered = resolve; });
let firstPage = true;
const updateClocks = initChromeDetail(lenis);

function initializePage() {
  cleanupPage();
  const disposers: Array<() => void> = [];
  let disposed = false;
  disposers.push(() => { disposed = true; });
  const home = document.querySelector<HTMLElement>('[data-home="true"]');
  stage.scroll = lenis ? lenis.scroll : scrollY;
  // Read the page's name before any headline is split into lines (a <br> counts as a space).
  const heading = document.querySelector<HTMLElement>('#swup h1')?.cloneNode(true) as HTMLElement | undefined;
  heading?.querySelectorAll('br').forEach(br => br.replaceWith(' '));
  const pageName = (heading?.textContent ?? '').replace(/\s+/g, ' ').trim();
  // On the first page the hero waits for the preloader; after a page change it waits for the curtain to lift.
  const arrival = firstPage ? entered : new Promise<void>(resolve => setTimeout(resolve, reduced ? 0 : 430));
  firstPage = false;
  const host = document.getElementById('world');
  if (host) void import('./world').then(({ createWorld }) => {
    if (!disposed && host.isConnected) disposers.push(createWorld(host));
  }).catch(() => { host.dataset.model = 'unavailable'; });
  disposers.push(initMagnetic(), initSplitReveals(), initPageDetail(), initVelocityMarquee(lenis), initScrollProgress());
  if (home) disposers.push(initHome({ lenis, reduced, entered: arrival }));
  // The /book/ scene and the contact section's strip of open days.
  disposers.push(initBooking());
  // The Alias garage is a private preview route; its engine loads only when the page exists.
  const garageHost = document.querySelector<HTMLElement>('[data-garage]');
  if (garageHost) void import('./garage/garage').then(({ createGarage }) => {
    if (!disposed && garageHost.isConnected) disposers.push(createGarage(garageHost, lenis));
  }).catch(error => { console.warn('Garage unavailable', error); garageHost.dataset.state = 'unavailable'; });
  const context = gsap.context(() => {
    if (reduced) return;
    gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach(el => gsap.from(el, { y: 44, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 92%', once: true } }));
  });
  disposers.push(() => context.revert());
  // The header centre names the page; on the home page the chapter rail keeps it in step with the scroll.
  const status = document.querySelector<HTMLElement>('[data-header-status]');
  if (status) status.textContent = home ? `Portfolio · ${new Date().getFullYear()}` : pageName;
  updateClocks();
  measureFooter();
  ScrollTrigger.refresh();
  cleanupPage = () => disposers.forEach(fn => fn());
}

swup.hooks.on('visit:start', () => sound.cue('whoosh'));
swup.hooks.before('content:replace', () => { setMenu(false); cleanupPage(); cleanupPage = () => {}; });
// The mobile "Book a call" bar is chrome: set up once, re-evaluated after every page change.
const updateBookBar = initBookBar();
swup.hooks.on('page:view', () => { initializePage(); lenis?.resize(); ScrollTrigger.refresh(); updateBookBar(); });
new ResizeObserver(measureFooter).observe(footer);
addEventListener('resize', measureFooter);

initCursor();
if (!root.classList.contains('preloaded')) lenis?.stop();
initPreloader(withSound => { lenis?.start(); if (withSound) void sound.set(true); }, () => markEntered());
initializePage();

// Restore an initial deep link after the sticky chapters and scroll owner exist.
// Native hash scrolling can otherwise race the first ScrollTrigger refresh.
if (location.hash) {
  const initialHash = location.hash;
  requestAnimationFrame(() => {
    if (location.hash !== initialHash) return;
    const target = swup.getAnchorElement(initialHash);
    if (!(target instanceof HTMLElement)) return;
    ScrollTrigger.refresh();
    if (lenis) { lenis.resize(); lenis.scrollTo(target, { immediate: true, force: true }); }
    else target.scrollIntoView();
  });
}
