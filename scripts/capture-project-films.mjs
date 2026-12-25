// Films a short scroll-through of each live project site and saves it as a looping clip.
// Run with: npm run films            (all sites)
//           npm run films -- hokkaido (one site)
// Output:   public/videos/<slug>.webm + public/videos/<slug>.webp (first frame, used as the still)
// The clip scrolls down and back up, so it loops without a jump. Needs Chrome and Playwright's
// bundled ffmpeg (npx playwright install ffmpeg), or an ffmpeg on PATH / in FFMPEG_PATH.
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const films = [
  { slug: 'the-hooked-tales', url: 'https://thehookedtales.netlify.app/', distance: 2500, seconds: 6.5 },
  { slug: 'hokkaido', url: 'https://hokkaidojapres.netlify.app/', distance: 2400, seconds: 6.5 },
  { slug: 'v20-vr-cricket', url: 'https://v20vrcricket.vercel.app/', enter: 'Enter Virtual Arena', settle: 4500, distance: 3000, seconds: 7 },
  { slug: 'porca-vaca', url: 'https://pnv-kappa.vercel.app/', settle: 7000, distance: 3300, seconds: 7.5 },
  // Contrail has no entry gate, but its cookie banner covers the lower third until it is answered.
  { slug: 'contrail', url: 'https://contrailclientview.vercel.app/', enter: 'Reject optional', settle: 3500, distance: 4200, seconds: 8 },
  // The current Contrail film is cut from the owner's own screen recording instead (npm run film); this entry is the fallback.
];
const VIEW = { width: 1280, height: 800 };
const OUT = { width: 960, height: 600 };
const FPS = 30;
const outDir = fileURLToPath(new URL('../public/videos/', import.meta.url));

async function findFfmpeg() {
  if (process.env.FFMPEG_PATH && existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH;
  if (spawnSync('ffmpeg', ['-version']).status === 0) return 'ffmpeg';
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ms-playwright'),
    join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')].filter(Boolean);
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const dir of (await readdir(root)).filter(d => d.startsWith('ffmpeg')).sort().reverse()) {
      for (const name of ['ffmpeg-win64.exe', 'ffmpeg-mac', 'ffmpeg-linux']) {
        const candidate = join(root, dir, name);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  throw new Error('ffmpeg not found. Run "npx playwright install ffmpeg" or set FFMPEG_PATH.');
}

const ease = t => -(Math.cos(Math.PI * t) - 1) / 2;

async function film(browser, ffmpeg, { slug, url, enter, settle = 3500, distance, seconds }) {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 1 });
  const response = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  if (!response || response.status() >= 400) { await page.close(); return console.log(`skip  ${slug}: ${url} answered ${response?.status()}`); }
  await page.waitForTimeout(1500);
  if (enter) {
    await page.getByText(enter, { exact: false }).first().click({ timeout: 8000 }).catch(() => console.log(`      ${slug}: no "${enter}" gate found`));
  }
  await page.waitForTimeout(settle);
  const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const travel = Math.min(distance, max);
  if (travel < 200) { await page.close(); return console.log(`skip  ${slug}: the page does not scroll`); }
  // Warm pass: trigger lazy images and scroll reveals so the filmed pass is fully painted.
  for (let y = 0; y <= travel; y += 260) { await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), y); await page.waitForTimeout(90); }
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(900);

  const count = Math.round(seconds * FPS);
  const frames = [];
  for (let i = 0; i < count; i++) {
    const hold = Math.min(1, Math.max(0, (i - 10) / (count - 20))); // rest briefly at both ends
    await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), Math.round(travel * ease(hold)));
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const shot = await page.screenshot({ type: 'jpeg', quality: 92 });
    frames.push(await sharp(shot).resize(OUT.width, OUT.height).jpeg({ quality: 90 }).toBuffer());
  }
  await page.close();

  await sharp(frames[0]).webp({ quality: 82 }).toFile(join(outDir, `${slug}.webp`));
  const file = join(outDir, `${slug}.webm`);
  const encoder = spawn(ffmpeg, ['-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-y', '-an', '-r', String(FPS), '-c:v', 'vp8', '-qmin', '4', '-qmax', '42', '-crf', '12', '-deadline', 'good', '-speed', '2', '-b:v', '1100k', '-threads', '4', file],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((resolve, reject) => encoder.on('close', code => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`)))));
  for (const frame of [...frames, ...frames.slice(1, -1).reverse()]) {
    if (!encoder.stdin.write(frame)) await new Promise(resolve => encoder.stdin.once('drain', resolve));
  }
  encoder.stdin.end();
  await done;
  console.log(`film  ${slug}: ${(frames.length * 2 / FPS).toFixed(1)} s, ${((await stat(file)).size / 1048576).toFixed(2)} MB`);
}

await mkdir(outDir, { recursive: true });
const only = process.argv.slice(2);
const ffmpeg = await findFfmpeg();
const browser = await chromium.launch({ channel: 'chrome' });
// A plain run films every public project; a draft is filmed only when named on the command line.
for (const item of films.filter(f => (only.length ? only.includes(f.slug) : !f.draft))) {
  await film(browser, ffmpeg, item).catch(error => console.log(`fail  ${item.slug}: ${error.message.split('\n')[0]}`));
}
await browser.close();
