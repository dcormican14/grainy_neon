#!/usr/bin/env node
/**
 * Prints the built /resume page to a tagged, text-based PDF.
 *
 *   npm run build && npm run resume:pdf
 *   node scripts/build-resume-pdf.mjs --outDir .tmp/content/dist --port 4339 --out public/resume.pdf
 *
 * Options
 *   --outDir <dir>  the built site to print from (default: dist)
 *   --port <n>      local port for the temporary server (default: 4339)
 *   --out <file>    where to write the PDF (default: public/resume.pdf)
 *
 * It serves the build with a tiny built-in static server rather than
 * `astro preview`: Astro 7 allows only one preview server per project and
 * refuses to start a second one, and an in-process server can't be left
 * running on Windows if the script fails. Playwright drives the installed
 * Chrome (channel "chrome"; no browser download), emulates print media and
 * writes a Letter PDF with `tagged` (accessible structure tree) and `outline`
 * (bookmarks from the headings).
 *
 * public/ is copied into the build, so run `npm run build` again afterwards
 * to ship the refreshed PDF.
 */
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { chromium } from '@playwright/test';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const root = resolve(arg('outDir', 'dist'));
const port = Number(arg('port', '4339'));
const outFile = resolve(arg('out', 'public/resume.pdf'));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

async function isFile(path) {
  try {
    return (await stat(path)).isFile() ? path : null;
  } catch {
    return null;
  }
}

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url ?? '/', 'http://localhost');
      const rel = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, '');
      const target = join(root, rel);
      if (!target.startsWith(root)) {
        res.writeHead(403).end();
        return;
      }
      const hit =
        (await isFile(target)) ?? (await isFile(join(target, 'index.html'))) ?? (await isFile(`${target}.html`));
      if (!hit) {
        res.writeHead(404, { 'content-type': TYPES['.html'] }).end('Not found');
        return;
      }
      res.writeHead(200, { 'content-type': TYPES[extname(hit)] ?? 'application/octet-stream' });
      res.end(await readFile(hit));
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  return new Promise((resolveServer, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolveServer(server));
  });
}

async function main() {
  if (!(await isFile(join(root, 'resume', 'index.html'))) && !(await isFile(join(root, 'resume.html')))) {
    throw new Error(`No built /resume page in ${root}. Run \`npm run build\` first (or pass --outDir).`);
  }

  const server = await startServer();
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const context = await browser.newContext();
    // Skip the loader (repeat-visit behaviour); print styles hide it anyway.
    await context.addInitScript(() => {
      try {
        sessionStorage.setItem('gn:loaded', '1');
      } catch {
        /* ignore */
      }
    });
    const page = await context.newPage();
    await page.emulateMedia({ media: 'print', reducedMotion: 'reduce' });
    await page.goto(`http://127.0.0.1:${port}/resume/?tier=static`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);

    await mkdir(dirname(outFile), { recursive: true });
    await page.pdf({
      path: outFile,
      format: 'Letter',
      preferCSSPageSize: true, // @page { size: Letter; margin: … } in resume.astro
      printBackground: false,
      tagged: true,
      outline: true,
    });
    const { size } = await stat(outFile);
    console.log(`Wrote ${outFile} (${Math.round(size / 1024)} KB)`);
  } finally {
    await browser.close();
    await new Promise((done) => server.close(() => done()));
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
