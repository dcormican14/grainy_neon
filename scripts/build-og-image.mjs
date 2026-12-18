#!/usr/bin/env node
/**
 * Renders the Open Graph card (/dev/og) to public/og-image.png (1200 x 630).
 *
 *   npm run build && npm run og:image && npm run build
 *   node scripts/build-og-image.mjs --outDir dist --port 4338 --out public/og-image.png
 *
 * Options
 *   --outDir <dir>  the built site to render from (default: dist)
 *   --port <n>      local port for the temporary server (default: 4338)
 *   --out <file>    where to write the PNG (default: public/og-image.png)
 *
 * It serves the build with scripts/serve-dist.mjs (a child process that is
 * always stopped at the end), opens /dev/og/?tier=static in the installed
 * Chrome (Playwright channel "chrome"; no browser download) and takes a
 * 1200 x 630 screenshot. The static tier draws ONE frozen WebGL frame of the
 * real background (colorway 0, time 0), so the image is reproducible. If
 * WebGL2 is unavailable, the CSS background is captured instead.
 *
 * public/ is copied into the build, so run `npm run build` again afterwards
 * to ship the refreshed image.
 */
import { spawn } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const root = resolve(arg('outDir', 'dist'));
const port = Number(arg('port', '4338'));
const outFile = resolve(arg('out', 'public/og-image.png'));
const serveScript = join(dirname(fileURLToPath(import.meta.url)), 'serve-dist.mjs');

async function exists(path) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

function startServer() {
  const child = spawn(process.execPath, [serveScript, '--dir', root, '--port', String(port)], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolveServer, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`static server exited early (code ${code})`)));
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('serving')) resolveServer(child);
    });
  });
}

async function main() {
  if (!(await exists(join(root, 'dev', 'og', 'index.html')))) {
    throw new Error(`No built /dev/og page in ${root}. Run \`npm run build\` first (or pass --outDir).`);
  }

  const server = await startServer();
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    await page.goto(`http://127.0.0.1:${port}/dev/og/?tier=static`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    // The background reports its mode once its first frame is up (or CSS was chosen).
    await page.waitForFunction(() => document.documentElement.dataset.background, null, { timeout: 10000 });
    const mode = await page.evaluate(() => document.documentElement.dataset.background);
    if (mode === 'webgl') {
      await page.waitForSelector('.background__canvas.is-visible');
      // Static tier: the canvas fades in over 200 ms. Wait for the end of it.
      await page.waitForFunction(() => {
        const c = document.querySelector('.background__canvas');
        return c && getComputedStyle(c).opacity === '1';
      });
    }
    await mkdir(dirname(outFile), { recursive: true });
    await page.screenshot({ path: outFile, clip: { x: 0, y: 0, width: 1200, height: 630 } });
    const { size } = await stat(outFile);
    console.log(`Wrote ${outFile} (${Math.round(size / 1024)} KB, background: ${mode})`);
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
