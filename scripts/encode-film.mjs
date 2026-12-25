// Turns any screen recording or generated clip (MP4, MOV, WebM — whatever Chrome can play) into a
// looping project film for the site.
//
//   npm run film -- <input> <slug> [--start 0] [--end 12] [--fade 0.7] [--width 960] [--height 540] [--fps 30]
//
// Output: public/videos/<slug>.webm (VP8, no audio) and public/videos/<slug>.webp (first frame, the still).
// The last `--fade` seconds dissolve back into the first frame, so the loop has no jump.
// Chrome does the decoding (Playwright's bundled ffmpeg cannot read MP4); ffmpeg only encodes.
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const [input, slug] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const option = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? Number(args[i + 1]) : fallback; };
if (!input || !slug || !/^[a-z0-9-]+$/.test(slug)) {
  console.error('Usage: npm run film -- <input video> <slug> [--start s] [--end s] [--fade s] [--width px] [--height px] [--fps n]');
  process.exit(1);
}
const START = option('start', 0), FADE = option('fade', .7), FPS = option('fps', 30);
const WIDTH = option('width', 960), HEIGHT = option('height', 540);
const outDir = fileURLToPath(new URL('../public/videos/', import.meta.url));

function findFfmpeg() {
  if (process.env.FFMPEG_PATH && existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH;
  if (spawnSync('ffmpeg', ['-version']).status === 0) return 'ffmpeg';
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ms-playwright'),
    join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')].filter(Boolean);
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const dir of readdirSync(root).filter(d => d.startsWith('ffmpeg')).sort().reverse()) {
      for (const name of ['ffmpeg-win64.exe', 'ffmpeg-mac', 'ffmpeg-linux']) if (existsSync(join(root, dir, name))) return join(root, dir, name);
    }
  }
  throw new Error('ffmpeg not found. Run "npx playwright install ffmpeg" or set FFMPEG_PATH.');
}

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
// Opening the file directly gives Chrome's own media page, which is allowed to read local files.
await page.goto(pathToFileURL(resolve(input)).href, { waitUntil: 'commit' });
await page.waitForFunction(() => document.querySelector('video')?.readyState >= 1, null, { timeout: 30000 });
await page.addStyleTag({ content: `html,body{margin:0;background:#000;overflow:hidden} video{position:fixed!important;inset:0;width:${WIDTH}px!important;height:${HEIGHT}px!important;max-width:none!important;max-height:none!important;object-fit:cover}` });
const duration = await page.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.controls = false; v.muted = true; return v.duration; });
const END = Math.min(option('end', duration), duration);
if (!(END > START)) throw new Error(`Nothing to encode: start ${START}s, end ${END}s, video ${duration.toFixed(1)}s.`);

// requestVideoFrameCallback never fires in a headless page that is not compositing, so wait for
// `seeked` and then two animation frames for the new picture to reach the screen.
const seek = t => page.evaluate(t => new Promise(done => {
  const v = document.querySelector('video');
  v.addEventListener('seeked', () => requestAnimationFrame(() => requestAnimationFrame(() => done())), { once: true });
  v.currentTime = t;
  setTimeout(done, 3000);
}), t);

const count = Math.round((END - START) * FPS);
const frames = [];
for (let i = 0; i < count; i++) {
  await seek(START + i / FPS);
  frames.push(await page.screenshot({ type: 'jpeg', quality: 93 }));
  if (i % 60 === 0) process.stdout.write(`\rframes ${i}/${count}`);
}
await browser.close();
process.stdout.write(`\rframes ${count}/${count}\n`);

// Dissolve the tail into the opening frames so the loop is seamless.
const fadeFrames = Math.min(Math.round(FADE * FPS), Math.floor(count / 3));
for (let k = 0; k < fadeFrames; k++) {
  const index = count - fadeFrames + k;
  const alpha = (k + 1) / (fadeFrames + 1);
  const opening = await sharp(frames[0]).ensureAlpha(alpha).png().toBuffer();
  frames[index] = await sharp(frames[index]).composite([{ input: opening, blend: 'over' }]).jpeg({ quality: 93 }).toBuffer();
}

mkdirSync(outDir, { recursive: true });
await sharp(frames[0]).webp({ quality: 82 }).toFile(join(outDir, `${slug}.webp`));
const file = join(outDir, `${slug}.webm`);
const encoder = spawn(findFfmpeg(), ['-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0',
  '-y', '-an', '-r', String(FPS), '-c:v', 'vp8', '-qmin', '4', '-qmax', '44', '-crf', '14', '-deadline', 'good', '-speed', '1', '-b:v', '1300k', '-auto-alt-ref', '1', '-threads', '4', file],
  { stdio: ['pipe', 'inherit', 'inherit'] });
const done = new Promise((ok, fail) => encoder.on('close', code => (code === 0 ? ok() : fail(new Error(`ffmpeg exited with ${code}`)))));
for (const frame of frames) if (!encoder.stdin.write(frame)) await new Promise(r => encoder.stdin.once('drain', r));
encoder.stdin.end();
await done;
console.log(`film  ${slug}: ${((END - START)).toFixed(1)} s from ${input}, ${(statSync(file).size / 1048576).toFixed(2)} MB`);
