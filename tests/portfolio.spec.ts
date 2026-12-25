import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

// These journeys start after the preloader; tests/upgrade.spec.ts covers the gate itself.
test.beforeEach(async ({ page }) => { await page.addInitScript(() => sessionStorage.setItem('kannan:entered', '1')); });
test.beforeAll(async () => { await mkdir('artifacts', { recursive: true }); });

const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  return errors;
};

test('home: real content, the WebGL mark, the reel and page transitions', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await expect(page.locator('.mark-canvas canvas')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#world')).toHaveAttribute('data-model', 'ready', { timeout: 15000 });
  await expect(page.locator('html')).toHaveClass(/hero-in/);
  await expect(page.getByRole('heading', { name: 'Kannan', exact: true })).toBeVisible();
  const body = page.locator('body');
  for (const text of ['Tata Consultancy Services', 'Azure AI Fundamentals', 'Claude Certified Developer']) await expect(body).toContainText(text);
  for (const text of ['LoanFlow AI', 'Arvind Wealth Builder', 'Arvind Portfolio App', 'F&O Paper Trading Terminal', 'GPTASTRA is a one-person', 'Radia', 'VBA', 'End User Computing', 'AI-assisted', 'AI accelerates', 'faster with AI']) await expect(body).not.toContainText(text);
  await expect(page.locator('.experience-card').first()).toContainText('AI Developer');
  // Hokkaido's live site is offline: nothing on the home page may point at it.
  await expect(page.locator('a[href*="hokkaidojapres"]')).toHaveCount(0);
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  await page.waitForTimeout(2800);
  // The kinetic wordmark is fitted to the page margins.
  const word = await page.locator('.hero-wordmark').evaluate(el => {
    const letters = [...el.querySelectorAll('.hero-letter')].map(letter => letter.getBoundingClientRect());
    return { left: letters[0].left, right: letters[letters.length - 1].right, width: innerWidth };
  });
  expect(word.left).toBeGreaterThan(0);
  expect(word.right).toBeLessThanOrEqual(word.width);
  expect(word.right - word.left).toBeGreaterThan(word.width * .8);
  await page.screenshot({ path: 'artifacts/home-desktop.png' });
  expect(await fits(page)).toBeTruthy();

  await page.locator('.hero-foot a').click();
  await page.waitForTimeout(1800);
  await expect(page.locator('[data-work-title]')).toHaveText('Contrail');
  await page.getByRole('button', { name: 'Next project', exact: true }).click();
  await expect(page.locator('[data-work-title]')).toHaveText('The Hooked Tales');
  await page.getByRole('button', { name: 'Next project', exact: true }).click();
  await expect(page.locator('[data-work-title]')).toHaveText('Hokkaido');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'artifacts/works-desktop.png' });
  await page.getByRole('link', { name: 'Explore Hokkaido', exact: true }).click();
  await expect(page).toHaveURL(/\/work\/hokkaido\//);
  await expect(page.getByRole('heading', { name: 'Hokkaido', exact: true })).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/is-changing/);
  await expect(page.locator('.mark-canvas')).toHaveCount(0);
  // Hokkaido's live site answers 404, so its page says so instead of linking to it.
  await expect(page.getByRole('link', { name: 'Visit live website' })).toHaveCount(0);
  await expect(page.locator('a[href*="hokkaidojapres"]')).toHaveCount(0);
  await expect(page.locator('.detail-offline')).toHaveText('Live site currently offline');
  await expect(page.locator('.detail-offline')).toBeVisible();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'artifacts/hokkaido-desktop.png' });

  await page.getByRole('link', { name: 'Kannan — home', exact: true }).click();
  await expect(page.locator('.mark-canvas')).toHaveCount(1);
  await expect(page.locator('html')).not.toHaveClass(/is-changing/);
  // The full-screen menu jumps to a section and closes itself.
  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  await expect(page.locator('#site-menu')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'artifacts/menu-desktop.png' });
  await page.locator('#site-menu').getByRole('link', { name: 'About', exact: true }).click();
  await expect(page.locator('#site-menu')).toBeHidden();
  await page.locator('.profile-portrait').scrollIntoViewIfNeeded();
  await expect(page.locator('.profile-portrait img')).toBeVisible();
  const portrait = await page.locator('.profile-portrait img').evaluate((img: HTMLImageElement) => ({ loaded: img.complete && img.naturalWidth > 0, src: img.currentSrc }));
  expect(portrait.loaded).toBeTruthy();
  expect(portrait.src).toMatch(/kannan-hero-(720|1080)\.webp$/);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: 'artifacts/about-desktop.png' });
  expect(errors).toEqual([]);
});

test('all project routes, films and assets resolve', async ({ page, request }) => {
  await page.goto('/works/');
  const cards = page.locator('.project-index-card');
  await expect(cards).toHaveCount(5);
  // The cards lead to the case studies, never straight to a live site (Hokkaido's is offline).
  await expect(page.locator('a[href*="hokkaidojapres"]')).toHaveCount(0);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'artifacts/work-index-desktop.png', fullPage: true });
  const hrefs = await cards.evaluateAll(elements => elements.map(el => el.getAttribute('href')!));
  expect(hrefs).toEqual(['contrail', 'the-hooked-tales', 'hokkaido', 'v20-vr-cricket', 'porca-vaca'].map(slug => `/work/${slug}/`));
  for (const href of hrefs) {
    expect((await request.get(href)).status()).toBe(200);
    await page.goto(href);
    await expect(page.locator('h1')).toBeVisible();
    const cover = page.locator('.project-detail > figure img');
    await expect(cover).toBeVisible();
    await expect(cover).toHaveJSProperty('complete', true);
    expect(await cover.evaluate((img: HTMLImageElement) => img.naturalWidth > 0)).toBeTruthy();
    const film = page.locator('.project-detail > figure video');
    if (await film.count()) expect((await request.get((await film.getAttribute('data-src'))!)).status()).toBe(200);
    const screenshot = page.locator('.project-preview img');
    await screenshot.scrollIntoViewIfNeeded();
    await expect(screenshot).toBeVisible();
    await expect(screenshot).toHaveJSProperty('complete', true);
    expect(await screenshot.evaluate((img: HTMLImageElement) => img.naturalWidth > 1000)).toBeTruthy();
  }
  for (const slug of ['loanflow-ai', 'arvind-wealth-builder', 'arvind-portfolio-app', 'fo-paper-trading-terminal']) {
    expect((await request.get(`/work/${slug}/`)).status()).toBe(404);
  }
  await page.goto('/work/v20-vr-cricket/');
  await expect(page.getByRole('link', { name: 'Visit live website' })).toHaveAttribute('href', 'https://v20vrcricket.vercel.app/');
  // The cover film starts once it is on screen.
  await expect.poll(() => page.locator('.project-detail > figure video').evaluate((video: HTMLVideoElement) => !video.paused && video.currentTime > 0), { timeout: 15000 }).toBeTruthy();
  await page.screenshot({ path: 'artifacts/v20-detail-desktop.png', fullPage: true });
  await page.goto('/work/porca-vaca/');
  await expect(page.getByRole('link', { name: 'Visit live website' })).toHaveAttribute('href', 'https://pnv-kappa.vercel.app/');
  await expect(page.locator('a.next-project')).toHaveAttribute('href', '/work/contrail/');
  await page.screenshot({ path: 'artifacts/porca-vaca-detail.png', fullPage: true });
  // Contrail leads the work: 01 of 05, and its next project is the second in the list.
  await page.goto('/work/contrail/');
  await expect(page.getByRole('heading', { name: 'Contrail', exact: true })).toBeVisible();
  await expect(page.locator('.detail-top .micro-label')).toHaveText('01 / 05');
  await expect(page.getByRole('link', { name: 'Visit live website' })).toHaveAttribute('href', 'https://contrailclientview.vercel.app/');
  await expect(page.getByRole('link', { name: 'Open Contrail live website' })).toHaveAttribute('href', 'https://contrailclientview.vercel.app/');
  await expect(page.locator('a.next-project')).toHaveAttribute('href', '/work/the-hooked-tales/');
  expect((await request.get('/videos/contrail.webm')).status()).toBe(200);
  await page.screenshot({ path: 'artifacts/contrail-detail.png', fullPage: true });
  await page.goto('/');
  expect((await request.get('/models/k-mark.glb')).status()).toBe(200);
});

test('mobile: menu, content and no sideways overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.mark-canvas canvas')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(2800);
  await page.screenshot({ path: 'artifacts/home-mobile.png' });
  expect(await fits(page)).toBeTruthy();
  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  await expect(page.locator('.menu-button')).toHaveAttribute('aria-expanded', 'true');
  await page.waitForTimeout(1400);
  await page.screenshot({ path: 'artifacts/menu-mobile.png' });
  await page.locator('#site-menu').getByRole('link', { name: 'About', exact: true }).click();
  await expect(page.locator('.menu-button')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#site-menu')).toBeHidden();
  await page.waitForTimeout(1400);
  await page.locator('.profile-portrait').scrollIntoViewIfNeeded();
  await expect(page.locator('.profile-portrait img')).toBeVisible();
  expect(await fits(page)).toBeTruthy();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'artifacts/about-mobile.png' });
  // Every later section must also stay inside the screen.
  for (const id of ['experience', 'credentials', 'capabilities', 'contact']) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    expect(await fits(page), `${id} overflows`).toBeTruthy();
  }
  await page.goto('/works/');
  await expect(page.locator('.project-index-card')).toHaveCount(5);
  expect(await fits(page)).toBeTruthy();
  await page.goto('/work/the-hooked-tales/');
  await expect(page.locator('h1')).toBeVisible();
  expect(await fits(page)).toBeTruthy();
  // A short laptop screen still shows the reel's controls.
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.goto('/#works');
  const next = page.getByRole('button', { name: 'Next project', exact: true });
  await expect(next).toBeInViewport();
  await next.click();
  await expect(page.locator('[data-work-title]')).toHaveText('The Hooked Tales');
  await expect(next).toBeInViewport();
  await page.waitForTimeout(1300);
  await page.screenshot({ path: 'artifacts/works-short-screen.png' });
});

test('reduced motion: nothing is pinned and every project is listed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const cards = page.locator('.gallery-card');
  await expect(cards).toHaveCount(5);
  for (const card of await cards.all()) await expect(card).toHaveCSS('opacity', '1');
  for (const selector of ['.hero-stage', '.works-stage', '.experience-pin']) {
    expect(await page.locator(selector).evaluate(el => getComputedStyle(el).position), selector).toBe('relative');
  }
  await expect(page.locator('html')).toHaveClass(/hero-in/);
  await expect(page.getByRole('heading', { name: 'Kannan', exact: true })).toBeVisible();
  await expect(page.locator('.hero-tagline')).toBeVisible();
  await expect(page.locator('.gallery-card-caption').first()).toBeVisible();
  await expect(page.locator('.sound-button')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('html')).not.toHaveClass(/footer-reveal/);
  expect(await fits(page)).toBeTruthy();
});

test('the hero hands over to a five-project reel as the page scrolls', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#world')).toHaveAttribute('data-model', 'ready', { timeout: 15000 });
  await page.waitForTimeout(2800);
  const first = page.locator('.hero-letter').first();
  const restLeft = await first.evaluate(el => el.getBoundingClientRect().left);
  const heroEnd = await page.locator('.hero').evaluate(el => (el as HTMLElement).offsetHeight - (el.querySelector('.hero-stage') as HTMLElement).offsetHeight);
  await page.evaluate(top => window.scrollTo(0, top), heroEnd * .3);
  await page.waitForTimeout(900);
  // The word stretches and its letters leave to the sides; the supporting text clears.
  expect(await first.evaluate(el => el.getBoundingClientRect().left)).toBeLessThan(restLeft - 40);
  expect(Number(await page.locator('.hero-tagline').evaluate(el => getComputedStyle(el).opacity))).toBeLessThan(.05);
  await page.screenshot({ path: 'artifacts/hero-stretch.png' });
  await page.evaluate(top => window.scrollTo(0, top), heroEnd * .7);
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'artifacts/hero-handover.png' });
  await page.evaluate(top => window.scrollTo(0, top), heroEnd);
  await page.waitForTimeout(900);
  await expect(page.locator('[data-work-title]')).toHaveText('Contrail');
  await expect(page.locator('[data-work-link]')).toHaveAttribute('href', '/work/contrail/');
  // The screen in front plays its film.
  await expect.poll(() => page.locator('.gallery-card').first().locator('video').evaluate((video: HTMLVideoElement) => !video.paused && video.currentTime > 0), { timeout: 15000 }).toBeTruthy();
  await expect(page.locator('.works-count')).toContainText('/ 05');
  await expect(page.locator('.work-ticks i')).toHaveCount(5);
  const reel = [['The Hooked Tales', 'the-hooked-tales'], ['Hokkaido', 'hokkaido'], ['V20 — VR Cricket', 'v20-vr-cricket'], ['Porca & Vaca', 'porca-vaca']];
  for (const [index, [title, slug]] of reel.entries()) {
    await page.getByRole('button', { name: 'Next project', exact: true }).click();
    await expect(page.locator('[data-work-title]')).toHaveText(title);
    await expect(page.locator('[data-work-number]')).toHaveText(`0${index + 2}`);
    // The reel only ever links to the case study, so an offline live site is never one click away.
    await expect(page.locator('[data-work-link]')).toHaveAttribute('href', `/work/${slug}/`);
  }
  await expect(page.locator('.work-ticks i').nth(4)).toHaveClass(/active/);
  await expect(page.getByRole('button', { name: 'Next project', exact: true })).toBeDisabled();
  // Contrail leads the reel; the last screen is Porca & Vaca.
  await expect(page.locator('.gallery-card').first().locator('video')).toHaveAttribute('data-src', '/videos/contrail.webm');
  await expect(page.locator('.gallery-card').nth(4).locator('video')).toHaveAttribute('data-src', '/videos/porca-vaca.webm');
  await page.waitForTimeout(1300);
  await page.screenshot({ path: 'artifacts/porca-vaca-reel.png' });
  await page.locator('[data-work-link]').click();
  await expect(page).toHaveURL(/\/work\/porca-vaca\//);
});

test('experience travels sideways and the footer is revealed from under the page', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1500);
  const section = page.locator('.experience');
  const travel = await section.evaluate(el => parseFloat(getComputedStyle(el).getPropertyValue('--travel')));
  expect(travel).toBeGreaterThan(300);
  const top = await section.evaluate(el => (el as HTMLElement).getBoundingClientRect().top + scrollY);
  const x = () => page.locator('.experience-track').evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m41);
  await page.evaluate(y => window.scrollTo(0, y), top + 10);
  await page.waitForTimeout(1200);
  const start = await x();
  await page.evaluate(y => window.scrollTo(0, y), top + travel * .8);
  await page.waitForTimeout(1400);
  expect(await x()).toBeLessThan(start - travel * .5);
  await expect(page.locator('.experience-pin')).toBeInViewport();
  await page.screenshot({ path: 'artifacts/experience-desktop.png' });

  await expect(page.locator('html')).toHaveClass(/footer-reveal/);
  expect(await page.locator('.site-footer').evaluate(el => getComputedStyle(el).position)).toBe('fixed');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(2200);
  await expect(page.locator('.footer-name')).toBeInViewport();
  const name = await page.locator('.footer-name').evaluate(el => { const r = el.getBoundingClientRect(); return { right: r.right, width: innerWidth }; });
  expect(name.right).toBeLessThanOrEqual(name.width);
  await page.screenshot({ path: 'artifacts/footer-desktop.png' });
});
