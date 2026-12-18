/**
 * Performance budget: under 60 KB of gzipped JavaScript on the home page,
 * full tier, desktop with a fine pointer (the heaviest case: WebGL shader
 * chunk and Lenis both load). Every JS file the page requests is fetched
 * again and gzipped here (level 9, what most static hosts serve), and the
 * per-file breakdown is attached to the report.
 */
import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { gotoReady, waitForBackground } from './helpers';

const BUDGET_BYTES = 60 * 1024;

test('home page, full tier, desktop: total gzipped JS < 60 KB', async ({ page, request }) => {
  const scripts = new Set<string>();
  page.on('request', (req) => {
    if (req.resourceType() === 'script' || /\.m?js(\?|$)/.test(req.url())) scripts.add(req.url());
  });

  await gotoReady(page, '/', 'full');
  expect(await waitForBackground(page)).toBe('webgl');
  await expect(page.locator('html')).toHaveAttribute('data-scroll', 'lenis');
  // Scroll the whole page so anything lazy (images, idle imports) has loaded.
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
  });
  await page.waitForLoadState('networkidle');

  const rows: { file: string; raw: number; gzip: number }[] = [];
  for (const url of scripts) {
    const body = await (await request.get(url)).body();
    rows.push({ file: new URL(url).pathname, raw: body.length, gzip: gzipSync(body, { level: 9 }).length });
  }
  // The inline head script (tier detection) ships inside the HTML; reported for completeness.
  const inline = await page.evaluate(() =>
    [...document.querySelectorAll('script:not([src])')].map((s) => s.textContent ?? '').join('\n'),
  );
  const inlineGzip = gzipSync(Buffer.from(inline), { level: 9 }).length;

  rows.sort((a, b) => b.gzip - a.gzip);
  const total = rows.reduce((n, r) => n + r.gzip, 0);
  const table = [
    ...rows.map((r) => `${(r.gzip / 1024).toFixed(1).padStart(6)} KB gz  ${(r.raw / 1024).toFixed(1).padStart(6)} KB raw  ${r.file}`),
    `${(total / 1024).toFixed(1).padStart(6)} KB gz  total over ${rows.length} files (budget ${BUDGET_BYTES / 1024} KB)`,
    `${(inlineGzip / 1024).toFixed(1).padStart(6)} KB gz  inline scripts in the HTML (not counted)`,
  ].join('\n');
  console.log(`\nJS budget, home page (full tier, desktop):\n${table}`);
  await test.info().attach('js-budget.txt', { body: table, contentType: 'text/plain' });
  expect(rows.length).toBeGreaterThan(0);
  expect(total).toBeLessThan(BUDGET_BYTES);
});
