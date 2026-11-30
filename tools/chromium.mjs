// One place that finds a Chromium for the publish and test tools, on any machine.
// Order: ARUN_CHROMIUM, then the Playwright cache for this platform, then Playwright's own pinned path.
// findChromium({ gpu: true }) prefers a full Chrome (WebGL pages need one); without it a headless shell is fine.
import { chromium } from 'playwright-core';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, platform } from 'node:os';

function caches() {
  const out = [];
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) out.push(process.env.PLAYWRIGHT_BROWSERS_PATH);
  const p = platform();
  if (p === 'darwin') out.push(join(homedir(), 'Library/Caches/ms-playwright'));
  else if (p === 'win32') out.push(join(process.env.LOCALAPPDATA || join(homedir(), 'AppData/Local'), 'ms-playwright'));
  else out.push(join(homedir(), '.cache/ms-playwright'));
  return out.filter((d) => existsSync(d));
}

const FULL = ['chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-win64/chrome.exe', 'chrome-win/chrome.exe'];
const SHELL = ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-headless-shell-linux/headless_shell', 'chrome-headless-shell-win64/chrome-headless-shell.exe'];

export function findChromium({ gpu = false } = {}) {
  if (process.env.ARUN_CHROMIUM && existsSync(process.env.ARUN_CHROMIUM)) return process.env.ARUN_CHROMIUM;
  for (const cache of caches()) {
    const dirs = readdirSync(cache).filter((d) => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => Number(b.split('-').pop()) - Number(a.split('-').pop()));
    const tries = gpu ? [FULL] : [SHELL, FULL];
    for (const list of tries) for (const d of dirs) for (const rel of list) if (existsSync(join(cache, d, rel))) return join(cache, d, rel);
  }
  try {
    const p = chromium.executablePath();
    if (p && existsSync(p)) return p;
  } catch {}
  return null;
}

export async function launchChromium({ gpu = false, args = [] } = {}) {
  const executablePath = findChromium({ gpu });
  if (!executablePath) throw new Error('No Chromium found. Set ARUN_CHROMIUM to a Chromium or Chrome binary, or run: npx playwright-core install chromium');
  const gpuArgs = gpu ? (platform() === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']) : [];
  const browser = await chromium.launch({ executablePath, headless: true, args: [...gpuArgs, ...args] });
  return { browser, executablePath, version: browser.version() };
}
