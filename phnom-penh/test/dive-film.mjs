// The way in and the way out as a video, cut into frames to look at: node test/dive-film.mjs [outDir] [w] [h] [corner]
import { chromium } from 'playwright-core';
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { serve, EXE } from './touch-sizes.mjs';
const out = process.argv[2] || 'test/results/touch/dive/film'; rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const w = +(process.argv[3] || 390), h = +(process.argv[4] || 844), i = +(process.argv[5] || 9);
const srv = serve(); const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: w < 900, recordVideo: { dir: out, size: { width: w, height: h } } });
const page = await ctx.newPage(); const t0 = Date.now();
await page.goto(`http://localhost:${srv.address().port}/?nocoach`);
await page.waitForFunction(() => window.__ready && window.__ready.full, null, { timeout: 40000 });
await page.waitForTimeout(7000);   // the opening title fades
const tIn = (Date.now() - t0) / 1000; await page.evaluate(i => __touch.dive(i), i);
await page.waitForTimeout(3200);
const tOut = (Date.now() - t0) / 1000; await page.evaluate(() => __touch.diveOut());
await page.waitForTimeout(1600);
await ctx.close(); await browser.close(); srv.close();
const vid = readdirSync(out).find(f => f.endsWith('.webm')); renameSync(`${out}/${vid}`, `${out}/dive.webm`);
for (const [name, t, n] of [['in', tIn, 16], ['out', tOut, 12]])
  execFileSync('ffmpeg', ['-loglevel', 'error', '-ss', String(Math.max(0, t - 0.05)), '-i', `${out}/dive.webm`, '-vf', `fps=10,scale=${Math.round(w * 400 / h)}:400,tile=${n}x1:padding=6`, '-frames:v', '1', '-y', `${out}/film-${name}.jpg`]);
console.log('in at', tIn.toFixed(2), 'out at', tOut.toFixed(2));
