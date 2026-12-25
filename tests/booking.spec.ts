import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { handleBooking, type Send } from '../api/book';

/* Bookings: the /book/ scene, its deep links and outcomes, the calls to action that lead to it,
   and the server handler. Every browser test runs on a fixed clock, so the calendar is the same
   whenever the suite runs: Wednesday 18 November 2026, 09:55 in Chennai (IST, UTC+5:30).
   With 24 hours' notice the first open slot is Thursday 19 November, 10:00 IST. */

const WEDNESDAY = new Date('2026-11-18T04:25:00Z');
const THU_10_IST = '2026-11-19T04:30:00.000Z';

async function start(page: Page, path = '/book/') {
  await page.addInitScript(() => sessionStorage.setItem('kannan:entered', '1'));
  await page.clock.install({ time: WEDNESDAY });
  await page.goto(path);
}
const day = (page: Page, key: string) => page.locator(`.cal-day[data-day="${key}"]`);
async function fillDetails(page: Page) {
  await page.fill('#bk-name', 'Ada Lovelace');
  await page.fill('#bk-email', 'ada@example.com');
  await page.fill('#bk-company', 'Analytical Engines');
  await page.locator('.chip', { hasText: 'Website' }).click();
  await page.fill('#bk-message', 'A site for a small studio.');
}
async function pickThursdayTen(page: Page) {
  await day(page, '2026-11-19').click();
  await page.locator(`.slot[data-slot="${THU_10_IST}"]`).click();
}

test.describe('the /book/ scene (Chennai time)', () => {
  test.use({ timezoneId: 'Asia/Kolkata' });

  test('the month grid renders with open, past, weekend and today states', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await start(page);
    await expect(page.locator('[data-cal-month]')).toHaveText('November 2026');
    await expect(page.locator('[data-cal-body] td')).toHaveCount(42);
    await expect(page.locator('.cal-day')).toHaveCount(30);
    // Past days, today (inside the notice window) and the weekend are not selectable.
    for (const key of ['2026-11-02', '2026-11-17', '2026-11-18', '2026-11-21', '2026-11-22', '2026-11-28', '2026-11-29'])
      await expect(day(page, key), key).toHaveAttribute('aria-disabled', 'true');
    await expect(day(page, '2026-11-18')).toHaveClass(/is-today/);
    await expect(day(page, '2026-11-18')).toHaveAttribute('aria-current', 'date');
    await expect(day(page, '2026-11-17')).toHaveAttribute('aria-label', /past/);
    await expect(day(page, '2026-11-21')).toHaveAttribute('aria-label', /unavailable/);
    const open = await page.locator('.cal-day.is-open').evaluateAll(els => els.map(el => (el as HTMLElement).dataset.day));
    expect(open).toEqual(['2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30']);
    // Clicking an unavailable day does nothing (dispatched directly: Playwright will not click an aria-disabled button).
    await day(page, '2026-11-21').dispatchEvent('click');
    await expect(page.locator('.slot')).toHaveCount(0);
    await expect(page.locator('[data-cal-prev]')).toBeDisabled();
    await page.locator('[data-cal-next]').click();
    await expect(page.locator('[data-cal-month]')).toHaveText('December 2026');
    await expect(day(page, '2026-12-01')).toHaveClass(/is-open/);
    await expect(day(page, '2026-12-05')).toHaveAttribute('aria-disabled', 'true');
    // Same zone as the owner: the time-zone toggle has nothing to switch, so it is hidden.
    await expect(page.locator('[data-tz-toggle]')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('choosing a day shows its times without moving the layout', async ({ page }) => {
    await start(page);
    const before = await page.locator('.book-details').boundingBox();
    await day(page, '2026-11-19').click();
    await expect(day(page, '2026-11-19')).toHaveClass(/is-selected/);
    await expect(page.locator('[data-day-label]')).toHaveText('Thursday 19 November · 16 times');
    await expect(page.locator('.slot')).toHaveCount(16);
    await expect(page.locator('.slot').first()).toHaveText('10:00');
    await expect(page.locator('.slot').last()).toHaveText('17:30');
    await expect(page.locator('[data-sum-day]')).toHaveText('Thu 19 Nov');
    const after = await page.locator('.book-details').boundingBox();
    expect(Math.abs(after!.y - before!.y)).toBeLessThan(1);
  });

  test('a time and complete details enable sending', async ({ page }) => {
    await start(page);
    const send = page.locator('[data-send]');
    await expect(send).toHaveAttribute('aria-disabled', 'true');
    await pickThursdayTen(page);
    await expect(page.locator(`.slot[data-slot="${THU_10_IST}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-sum-time]')).toHaveText('10:00–10:30 IST');
    await expect(send).toHaveAttribute('aria-disabled', 'true');
    await fillDetails(page);
    await expect(page.locator('[data-sum-topic]')).toHaveText('Website');
    await expect(send).toHaveAttribute('aria-disabled', 'false');
    await expect(send).toHaveClass(/is-ready/);
  });

  test('bad input shows errors where they belong', async ({ page }) => {
    await start(page);
    // Sending with nothing chosen names every missing piece.
    await page.locator('[data-send]').click({ force: true });
    await expect(page.locator('#bk-slot-error')).toHaveText('Pick a day and a time.');
    await expect(page.locator('#bk-name-error')).toHaveText('Add your name.');
    await expect(page.locator('#bk-email-error')).toHaveText('Add your email so I can reply.');
    await expect(page.locator('#bk-topic-error')).toHaveText('Pick what the call is about.');
    await expect(page.locator('#bk-name')).toHaveAttribute('aria-invalid', 'true');
    // The first problem (the time) takes focus.
    await expect(page.locator('.cal-day[tabindex="0"]')).toBeFocused();
    await pickThursdayTen(page);
    await fillDetails(page);
    await page.fill('#bk-email', 'ada@example');
    await expect(page.locator('#bk-email-error')).toHaveText('That email doesn’t look right.');
    await expect(page.locator('#bk-email')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('[data-field="email"]')).toHaveClass(/has-error/);
    await expect(page.locator('#bk-slot-error')).toHaveText('');
    await expect(page.locator('[data-send]')).toHaveAttribute('aria-disabled', 'true');
    let posted = false;
    await page.route('**/api/book', route => { posted = true; return route.fulfill({ status: 200, body: '{"ok":true}' }); });
    await page.locator('[data-send]').click({ force: true });
    await expect(page.locator('#bk-email')).toBeFocused();
    expect(posted).toBe(false);
    await page.fill('#bk-email', 'ada@example.com');
    await expect(page.locator('#bk-email-error')).toHaveText('');
    await expect(page.locator('[data-send]')).toHaveAttribute('aria-disabled', 'false');
  });

  test('a sent request shows the confirmation and offers a tentative calendar file', async ({ page }) => {
    await start(page);
    let body: Record<string, string> = {};
    await page.route('**/api/book', async route => {
      body = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    await pickThursdayTen(page);
    await fillDetails(page);
    await page.locator('[data-send]').click();
    const sent = page.locator('[data-outcome="sent"]');
    await expect(sent).toBeVisible();
    await expect(page.locator('[data-stage]')).toBeHidden();
    await expect(sent.getByRole('heading', { name: 'On its way.' })).toBeFocused();
    await expect(page.locator('[data-out-slot]')).toHaveText('Thursday 19 November 2026 · 10:00–10:30 IST');
    await expect(page.locator('[data-out-email]')).toHaveText('ada@example.com');
    expect(body).toMatchObject({ name: 'Ada Lovelace', email: 'ada@example.com', company: 'Analytical Engines', topic: 'website', slot: THU_10_IST, timezone: expect.stringMatching(/Asia\/(Kolkata|Calcutta)/), website: '' });
    const download = page.waitForEvent('download');
    await sent.getByRole('button', { name: /Add to calendar/ }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('call-with-kannan-requested.ics');
    const ics = await readFile((await file.path())!, 'utf8');
    expect(ics).toContain('STATUS:TENTATIVE');
    expect(ics).toContain('DTSTART:20261119T043000Z');
    expect(ics).toContain('DTEND:20261119T050000Z');
    expect(ics).toContain('SUMMARY:Call with Kannan (requested)');
  });

  test('without email switched on, the fallback shows the whole request and Edit goes back', async ({ page }) => {
    await start(page);
    await page.route('**/api/book', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"not_configured"}' }));
    await pickThursdayTen(page);
    await fillDetails(page);
    await page.locator('[data-send]').click();
    const fallback = page.locator('[data-outcome="fallback"]');
    await expect(fallback).toBeVisible();
    await expect(page.locator('[data-outcome="sent"]')).toBeHidden();
    await expect(page.locator('[data-fallback-reason]')).toContainText('nothing was sent');
    await expect(page.locator('[data-fallback-text]')).toHaveText([
      'Call request',
      'When: Thursday 19 November 2026, 10:00–10:30 IST',
      'Name: Ada Lovelace',
      'Email: ada@example.com',
      'Company: Analytical Engines',
      'Topic: Website',
      '',
      'A site for a small studio.',
    ].join('\n'));
    await expect(fallback.getByRole('link', { name: /Message on LinkedIn/ })).toHaveAttribute('href', /linkedin\.com/);
    await fallback.getByRole('button', { name: /Edit the request/ }).click();
    await expect(page.locator('[data-stage]')).toBeVisible();
    await expect(page.locator('[data-result]')).toBeHidden();
    await expect(page.locator('#bk-name')).toHaveValue('Ada Lovelace');
    await expect(page.locator('#bk-email')).toHaveValue('ada@example.com');
    await expect(page.locator('input[name="topic"][value="website"]')).toBeChecked();
    await expect(page.locator(`.slot[data-slot="${THU_10_IST}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-send]')).toHaveAttribute('aria-disabled', 'false');
  });

  test('arrow keys move the focused day', async ({ page }) => {
    await start(page);
    const focused = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.day ?? '');
    // The roving tab stop starts on the first open day.
    await expect(page.locator('.cal-day[tabindex="0"]')).toHaveAttribute('data-day', '2026-11-19');
    await page.locator('.cal-day[tabindex="0"]').focus();
    await page.keyboard.press('ArrowRight');
    expect(await focused()).toBe('2026-11-20');
    await page.keyboard.press('ArrowDown');
    expect(await focused()).toBe('2026-11-27');
    await page.keyboard.press('ArrowLeft');
    expect(await focused()).toBe('2026-11-26');
    await page.keyboard.press('ArrowUp');
    expect(await focused()).toBe('2026-11-19');
    await page.keyboard.press('Home');
    expect(await focused()).toBe('2026-11-16');
    await page.keyboard.press('End');
    expect(await focused()).toBe('2026-11-22');
    await expect(page.locator('.cal-day[tabindex="0"]')).toHaveCount(1);
    // Moving past the month's end turns the page.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await focused()).toBe('2026-12-06');
    await expect(page.locator('[data-cal-month]')).toHaveText('December 2026');
    await page.keyboard.press('PageUp');
    expect(await focused()).toBe('2026-11-06');
    // Enter selects an open day.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight'); // 10 Nov is past: focusable, not selectable
    await page.keyboard.press('Enter');
    await expect(page.locator('.slot')).toHaveCount(0);
    await day(page, '2026-11-20').focus();
    await page.keyboard.press('Enter');
    await expect(day(page, '2026-11-20')).toHaveClass(/is-selected/);
    await expect(page.locator('.slot')).toHaveCount(16);
  });

  test('topic and day deep links preselect', async ({ page }) => {
    await start(page, '/book/?topic=ai-automation&day=2026-11-20');
    await expect(page.locator('input[name="topic"][value="ai-automation"]')).toBeChecked();
    await expect(day(page, '2026-11-20')).toHaveClass(/is-selected/);
    await expect(page.locator('.slot')).toHaveCount(16);
    await expect(page.locator('[data-sum-day]')).toHaveText('Fri 20 Nov');
    await expect(page.locator('[data-sum-topic]')).toHaveText('AI & automation');
    // A day that is not open, or not a date, is ignored.
    await page.goto('/book/?day=2026-11-21&topic=nonsense');
    await expect(page.locator('.cal-day.is-selected')).toHaveCount(0);
    await expect(page.locator('input[name="topic"]:checked')).toHaveCount(0);
  });

  test('no sideways overflow on a phone, the summary pinned to the bottom', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page);
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits()).toBeTruthy();
    await pickThursdayTen(page);
    await fillDetails(page);
    expect(await fits()).toBeTruthy();
    await page.locator('#bk-message').scrollIntoViewIfNeeded();
    const summary = await page.locator('[data-summary]').boundingBox();
    expect(summary!.y + summary!.height).toBeGreaterThan(844 - 2);
    expect(summary!.y + summary!.height).toBeLessThanOrEqual(844 + 1);
    await expect(page.locator('[data-send]')).toBeInViewport();
    await page.route('**/api/book', route => route.fulfill({ status: 503, body: '{"error":"not_configured"}' }));
    await page.locator('[data-send]').click();
    await expect(page.locator('[data-outcome="fallback"]')).toBeVisible();
    expect(await fits()).toBeTruthy();
  });
});

test.describe('the /book/ scene from New York', () => {
  test.use({ timezoneId: 'America/New_York' });

  test('the time-zone toggle switches every displayed time', async ({ page }) => {
    await start(page);
    const toggle = page.locator('[data-tz-toggle]');
    await expect(toggle).toBeVisible();
    await expect(toggle.getByRole('button', { name: 'Your time' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-tz-note]')).toHaveText(/^Times in New York · GMT.5 · your time$/);
    // Thursday 10:00 in Chennai is Wednesday 23:30 in New York.
    await expect(day(page, '2026-11-18')).toHaveClass(/is-open/);
    await day(page, '2026-11-18').click();
    await expect(page.locator('.slot')).toHaveText(['23:30']);
    await page.locator('.slot').first().click();
    await expect(page.locator('[data-sum-time]')).toHaveText('23:30–00:00 New York · 10:00 IST');
    await toggle.getByRole('button', { name: 'IST' }).click();
    await expect(toggle.getByRole('button', { name: 'IST' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-tz-note]')).toHaveText('Times in IST · GMT+5:30');
    // The chosen time is kept; it now sits on Thursday in Chennai.
    await expect(day(page, '2026-11-19')).toHaveClass(/is-selected/);
    await expect(page.locator('.slot').first()).toHaveText('10:00');
    await expect(page.locator(`.slot[data-slot="${THU_10_IST}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-sum-time]')).toHaveText('10:00–10:30 IST · 23:30 New York');
    await toggle.getByRole('button', { name: 'Your time' }).click();
    await expect(page.locator('.slot')).toHaveText(['23:30']);
  });
});

test.describe('calls to action', () => {
  test.use({ timezoneId: 'Asia/Kolkata' });

  test('the header and at least three scenes lead to /book/, through a page transition', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await start(page, '/');
    await expect(page.locator('.site-header .contact-pill')).toHaveAttribute('href', '/book/');
    await expect(page.locator('.site-header .contact-pill')).toContainText('Book a call');
    const scenes = {
      hero: page.locator('.hero-lede a'),
      reel: page.locator('.reel-cta a'),
      about: page.locator('.about-actions a[href^="/book/"]'),
      capabilities: page.locator('.capability-link'),
      statement: page.locator('.ai-statement a'),
      contact: page.locator('#contact .contact-circle'),
    };
    await expect(scenes.hero).toHaveAttribute('href', '/book/');
    await expect(scenes.reel).toHaveAttribute('href', '/book/?topic=website');
    await expect(scenes.about).toHaveAttribute('href', '/book/');
    await expect(scenes.capabilities).toHaveCount(4);
    expect(await scenes.capabilities.evaluateAll(els => els.map(el => el.getAttribute('href'))))
      .toEqual(['/book/?topic=website', '/book/?topic=ai-automation', '/book/?topic=something-else', '/book/?topic=website']);
    await expect(scenes.statement).toHaveAttribute('href', '/book/?topic=ai-automation');
    await expect(scenes.contact).toHaveAttribute('href', '/book/');
    await expect(page.locator('#site-menu a[href="/book/"]')).toHaveCount(1);
    await expect(page.locator('.footer-links a[href="/book/"]')).toHaveCount(1);
    await expect(page.locator('.footer-cta a')).toHaveAttribute('href', '/book/');
    // LinkedIn stays as the secondary way in.
    await expect(page.locator('#contact a[href*="linkedin.com"]')).toHaveCount(1);

    // The hero button arrives at the booking scene through Swup.
    await expect(page.locator('html')).toHaveClass(/hero-in/);
    await page.waitForTimeout(1600);
    await scenes.hero.click();
    await expect(page).toHaveURL(/\/book\/$/);
    await expect(page.locator('html')).not.toHaveClass(/is-changing/);
    await expect(page.locator('[data-header-status]')).toHaveText('Let’s find a time.');
    await expect(page.locator('.cal-day.is-open').first()).toBeVisible();
    await day(page, '2026-11-19').click();
    await expect(page.locator('.slot')).toHaveCount(16);

    // A capability row opens the form on its topic.
    await page.goto('/#capabilities');
    await page.locator('.capability-link').nth(1).click();
    await expect(page).toHaveURL(/\/book\/\?topic=ai-automation$/);
    await expect(page.locator('input[name="topic"][value="ai-automation"]')).toBeChecked();

    // Case studies, the works index and the 404 page close on a booking link too.
    await page.goto('/work/contrail/');
    await expect(page.locator('.closing-cta a')).toHaveAttribute('href', '/book/?topic=website');
    await page.goto('/works/');
    await expect(page.locator('.closing-cta a')).toHaveAttribute('href', '/book/');
    await page.goto('/this-page-does-not-exist/');
    await expect(page.locator('.lost-links a[href="/book/"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('the contact strip links the next open days into /book/', async ({ page }) => {
    await start(page, '/#contact');
    const chips = page.locator('[data-strip-list] a.slot-chip');
    await expect(chips).toHaveCount(4);
    expect(await chips.evaluateAll(els => els.map(el => el.getAttribute('href'))))
      .toEqual(['2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24'].map(key => `/book/?day=${key}`));
    await expect(chips.first()).toContainText('19 Nov');
    await expect(chips.first()).toContainText('from 10:00');
    await expect(page.locator('[data-strip-zone]')).toHaveText('Your time · Kolkata (GMT+5:30)');
    await expect(page.locator('#contact')).toHaveAttribute('data-bookbar-stop', '');
    await chips.nth(1).click();
    await expect(page).toHaveURL(/\/book\/\?day=2026-11-20$/);
    await expect(day(page, '2026-11-20')).toHaveClass(/is-selected/);
  });

  test('the mobile bar appears after the opening scene and steps aside for contact', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page, '/');
    const bar = page.locator('[data-book-bar]');
    await expect(bar).not.toHaveClass(/is-shown/);
    await expect(bar).toHaveAttribute('inert', '');
    await page.waitForTimeout(1200);
    const about = await page.evaluate(() => document.querySelector('#about')!.getBoundingClientRect().top + scrollY + 200);
    for (let y = 0; y < about; y += 400) { await page.mouse.wheel(0, 400); await page.waitForTimeout(40); }
    await expect(bar).toHaveClass(/is-shown/, { timeout: 5000 });
    await expect(bar).not.toHaveAttribute('inert', '');
    await expect(bar.getByRole('link', { name: /Book a call/ })).toHaveAttribute('href', '/book/');
    await page.waitForTimeout(1500); // let the smooth scroll from the wheel finish, or it carries the page back
    await page.evaluate(() => { const el = document.querySelector('.contact-row')!; scrollTo(0, el.getBoundingClientRect().top + scrollY - 200); });
    await expect(bar).not.toHaveClass(/is-shown/, { timeout: 5000 });
    // It never shows on the booking page itself.
    await page.goto('/book/');
    await page.mouse.wheel(0, 2000);
    await page.waitForTimeout(800);
    await expect(bar).not.toHaveClass(/is-shown/);
  });
});

/* ------------------------------------------------------------------ */
/* api/book.ts, called directly with a fake sender and a fixed clock   */
/* ------------------------------------------------------------------ */
test.describe('POST /api/book handler', () => {
  const env = { RESEND_API_KEY: 're_test_key', BOOKING_TO_EMAIL: 'owner@example.test' };
  const valid = { name: 'Ada Lovelace', email: 'ada@example.com', company: '', topic: 'website', message: 'Hello <b>there</b>', slot: THU_10_IST, timezone: 'Europe/London', website: '' };
  const request = (body: unknown, init: { method?: string; origin?: string; type?: string } = {}) => new Request('https://kannabuilds.vercel.app/api/book', {
    method: init.method ?? 'POST',
    headers: { 'Content-Type': init.type ?? 'application/json', Origin: init.origin ?? 'https://kannabuilds.vercel.app' },
    body: (init.method ?? 'POST') === 'GET' ? undefined : JSON.stringify(body),
  });
  const fakeSend = () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const send: Send = async (url, init) => { calls.push({ url, init }); return new Response('{"id":"x"}', { status: 200 }); };
    return { calls, send };
  };

  test('a valid request is emailed to the owner with the visitor as reply-to', async () => {
    const { calls, send } = fakeSend();
    const response = await handleBooking(request(valid), env, WEDNESDAY, send);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.resend.com/emails');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer re_test_key');
    const email = JSON.parse(String(calls[0].init.body));
    expect(email.to).toEqual(['owner@example.test']);
    expect(email.reply_to).toBe('ada@example.com');
    expect(email.from).toBe('Kannan bookings <onboarding@resend.dev>');
    expect(email.subject).toBe('Call request: Ada Lovelace, Thursday 19 November 10:00 IST');
    expect(email.text).toContain('When (your time): Thursday 19 November 2026, 10:00–10:30 IST');
    expect(email.text).toContain('Their time: Thursday 19 November 2026, 04:30–05:00 London (GMT)');
    // Visitor text is escaped in the HTML version.
    expect(email.html).toContain('Hello &lt;b&gt;there&lt;/b&gt;');
    expect(email.html).not.toContain('<b>there</b>');
  });

  test('a bad email is refused with a field error', async () => {
    const { calls, send } = fakeSend();
    const response = await handleBooking(request({ ...valid, email: 'ada@example' }), env, WEDNESDAY, send);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'invalid', fields: { email: 'That email doesn’t look right.' } });
    expect(calls).toHaveLength(0);
  });

  test('a weekend, past or too-soon slot is refused as unavailable', async () => {
    const { calls, send } = fakeSend();
    const saturday = await handleBooking(request({ ...valid, slot: '2026-11-21T04:30:00.000Z' }), env, WEDNESDAY, send);
    expect(saturday.status).toBe(422);
    expect(await saturday.json()).toMatchObject({ error: 'slot_unavailable', reason: 'not_a_slot' });
    const soon = await handleBooking(request({ ...valid, slot: '2026-11-18T09:30:00.000Z' }), env, WEDNESDAY, send);
    expect(soon.status).toBe(422);
    expect(await soon.json()).toMatchObject({ reason: 'too_soon' });
    const offGrid = await handleBooking(request({ ...valid, slot: '2026-11-19T04:40:00.000Z' }), env, WEDNESDAY, send);
    expect(offGrid.status).toBe(422);
    expect(calls).toHaveLength(0);
  });

  test('a filled honeypot answers 200 without sending', async () => {
    const { calls, send } = fakeSend();
    const response = await handleBooking(request({ ...valid, website: 'https://spam.example' }), env, WEDNESDAY, send);
    expect(response.status).toBe(200);
    expect(calls).toHaveLength(0);
  });

  test('missing configuration answers 503 not_configured', async () => {
    const { calls, send } = fakeSend();
    for (const partial of [{}, { RESEND_API_KEY: 're_test_key' }, { BOOKING_TO_EMAIL: 'owner@example.test' }]) {
      const response = await handleBooking(request(valid), partial, WEDNESDAY, send);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: 'not_configured' });
    }
    expect(calls).toHaveLength(0);
  });

  test('wrong method, wrong content type and other origins are refused', async () => {
    const { calls, send } = fakeSend();
    const get = await handleBooking(request(null, { method: 'GET' }), env, WEDNESDAY, send);
    expect(get.status).toBe(405);
    expect(get.headers.get('allow')).toBe('POST, OPTIONS');
    expect((await handleBooking(request(valid, { type: 'text/plain' }), env, WEDNESDAY, send)).status).toBe(415);
    expect((await handleBooking(request(valid, { origin: 'https://elsewhere.example' }), env, WEDNESDAY, send)).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  test('a rejection from Resend becomes 502', async () => {
    const send: Send = async () => new Response('{"message":"invalid"}', { status: 422 });
    const errors = console.error;
    console.error = () => {};
    try { expect((await handleBooking(request(valid), env, WEDNESDAY, send)).status).toBe(502); }
    finally { console.error = errors; }
  });
});

test('the owner address is never shipped to the browser', async ({ page }) => {
  // The address only exists as an environment variable on Vercel; nothing in the page may name an inbox.
  await page.addInitScript(() => sessionStorage.setItem('kannan:entered', '1'));
  await page.goto('/book/');
  const html = await page.content();
  expect(html).not.toMatch(/mailto:/i);
  expect(html).not.toMatch(/BOOKING_TO_EMAIL|RESEND_API_KEY/);
});
