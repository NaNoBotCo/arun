// One place that finds a Chromium for the city's tests and publish tools, on any machine (the root's tools/chromium.mjs is the same idea).
// Order: ARUN_CHROMIUM, then the newest full Chrome for Testing in the Playwright cache. The city page needs WebGL, so the headless shell is not used.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, platform } from 'node:os';

const P = platform();
const CACHE = process.env.PLAYWRIGHT_BROWSERS_PATH || (P === 'darwin' ? join(homedir(), 'Library/Caches/ms-playwright')
  : P === 'win32' ? join(process.env.LOCALAPPDATA || join(homedir(), 'AppData/Local'), 'ms-playwright') : join(homedir(), '.cache/ms-playwright'));
const FULL = ['chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  'chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-win64/chrome.exe', 'chrome-win/chrome.exe'];

function find() {
  if (process.env.ARUN_CHROMIUM) return process.env.ARUN_CHROMIUM;
  const dirs = existsSync(CACHE) ? readdirSync(CACHE).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]) : [];
  for (const d of dirs) for (const rel of FULL) if (existsSync(join(CACHE, d, rel))) return join(CACHE, d, rel);
  throw new Error('No Chromium found. Set ARUN_CHROMIUM to a Chrome binary, or run: npx playwright-core install chromium');
}
export const CHROMIUM = find();
export const GPU_ARGS = P === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
