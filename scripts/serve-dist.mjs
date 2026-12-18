#!/usr/bin/env node
/**
 * Tiny static file server for the built site (no dependencies).
 *
 *   node scripts/serve-dist.mjs [--dir dist] [--port 4340]
 *
 * Used by the Playwright suite (playwright.config.ts `webServer`) and by the
 * OG-image script. It behaves like a typical static host:
 * - `/path/` serves `/path/index.html`; `/path` serves `/path/index.html` too.
 * - Unknown paths get `404.html` with status 404.
 * - Text types are gzipped when the client accepts it (like any static host),
 *   so Lighthouse sees realistic transfer sizes. Pass --no-gzip to turn it off.
 *   (The JS budget test gzips the raw files itself either way.)
 * - `Cache-Control: no-store`, so a rebuilt `dist/` is always picked up.
 */
import { createServer } from 'node:http';
import { stat, readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const root = resolve(opt('dir', 'dist'));
const port = Number(opt('port', process.env.PORT || 4340));
const gzip = !args.includes('--no-gzip');
const COMPRESSIBLE = /^(text\/|application\/(json|xml|manifest)|image\/svg)/;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

async function isFile(p) {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}

async function resolvePath(urlPath) {
  let p;
  try {
    p = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const abs = normalize(join(root, p));
  if (abs !== root && !abs.startsWith(root + sep)) return null; // path traversal
  if (await isFile(abs)) return abs;
  const index = join(abs, 'index.html');
  if (await isFile(index)) return index;
  if (await isFile(abs + '.html')) return abs + '.html';
  return null;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  const file = await resolvePath(url.pathname);
  const status = file ? 200 : 404;
  const target = file ?? join(root, '404.html');
  try {
    let body = await readFile(target);
    const type = TYPES[extname(target).toLowerCase()] ?? 'application/octet-stream';
    const headers = { 'Content-Type': type, 'Cache-Control': 'no-store', Vary: 'Accept-Encoding' };
    if (gzip && COMPRESSIBLE.test(type) && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
      body = gzipSync(body);
      headers['Content-Encoding'] = 'gzip';
    }
    headers['Content-Length'] = body.length;
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`serving ${root} at http://127.0.0.1:${port}/`);
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
