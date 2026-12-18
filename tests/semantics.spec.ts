/**
 * Headings and semantics: one <h1> per page, no skipped heading levels, alt
 * text on every image, the canvas and decorative layers aria-hidden, landmarks,
 * and the head metadata (Open Graph image, canonical).
 */
import { expect, test } from '@playwright/test';
import { gotoReady, publicPages, skipLoader, waitForBackground } from './helpers';

for (const path of publicPages()) {
  test(`${path}: headings, alt text, aria-hidden decoration, landmarks`, async ({ page, context }) => {
    await skipLoader(context);
    await gotoReady(page, path, 'full');
    await waitForBackground(page);
    const s = await page.evaluate(() => {
      const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
        .filter((h) => !h.closest('[aria-hidden="true"], [hidden]'))
        .map((h) => ({ level: Number(h.tagName[1]), text: (h.textContent || '').trim().slice(0, 40) }));
      const skips: string[] = [];
      headings.forEach((h, i) => {
        const prev = i === 0 ? 0 : headings[i - 1].level;
        if (h.level > prev + 1) skips.push(`h${prev} → h${h.level} "${h.text}"`);
      });
      const imgsWithoutAlt = [...document.images].filter((img) => !img.hasAttribute('alt')).map((img) => img.src);
      const canvases = [...document.querySelectorAll('canvas')].map((c) => !!c.closest('[aria-hidden="true"]'));
      const svgsExposed = [...document.querySelectorAll('svg')]
        .filter((svg) => !svg.closest('[aria-hidden="true"]') && !svg.getAttribute('aria-label') && !svg.getAttribute('role'))
        .length;
      return {
        h1: headings.filter((h) => h.level === 1).length,
        first: headings[0]?.level,
        skips,
        imgsWithoutAlt,
        canvases,
        svgsExposed,
        background: document.querySelector('.background')?.getAttribute('aria-hidden'),
        loader: document.querySelector('[data-module="loader"]')?.getAttribute('aria-hidden'),
        main: document.querySelectorAll('main').length,
        nav: [...document.querySelectorAll('nav')].every((n) => n.hasAttribute('aria-label') || n.hasAttribute('aria-labelledby')),
        lang: document.documentElement.lang,
        title: document.title,
        ogImage: document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
        description: document.querySelector('meta[name="description"]')?.getAttribute('content'),
      };
    });
    expect.soft(s.h1, 'exactly one h1').toBe(1);
    expect.soft(s.first, 'the first heading is the h1').toBe(1);
    expect.soft(s.skips, 'skipped heading levels').toEqual([]);
    expect.soft(s.imgsWithoutAlt, 'images without alt').toEqual([]);
    expect.soft(s.canvases.every(Boolean), 'canvas aria-hidden').toBe(true);
    expect.soft(s.svgsExposed, 'svg icons not hidden from assistive tech').toBe(0);
    expect.soft(s.background, 'background aria-hidden').toBe('true');
    expect.soft(s.loader, 'loader aria-hidden').toBe('true');
    expect.soft(s.main, 'one main landmark').toBe(1);
    expect.soft(s.nav, 'every nav is labelled').toBe(true);
    expect.soft(s.lang).toBe('en');
    expect.soft(s.title.length).toBeGreaterThan(0);
    expect.soft(s.description?.length ?? 0).toBeGreaterThan(20);
    expect.soft(s.ogImage ?? '', 'og:image').toMatch(/\/og-image\.png$/);
  });
}

test('static assets: the OG image is 1200x630 and the resume PDF downloads', async ({ page, request }) => {
  const og = await request.get('/og-image.png');
  expect(og.status()).toBe(200);
  expect(og.headers()['content-type']).toContain('image/png');
  const png = await og.body();
  // PNG IHDR: width and height are big-endian uint32 at bytes 16 and 20.
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);

  await page.goto('/?tier=static');
  const link = page.locator('[data-module="resume-download"] a[download]').first();
  await expect(link).toHaveAttribute('href', '/resume.pdf');
  const pdf = await request.get('/resume.pdf');
  expect(pdf.status()).toBe(200);
  const head = (await pdf.body()).subarray(0, 5).toString('latin1');
  expect(head).toBe('%PDF-');
});

test('unknown paths get the 404 page with status 404', async ({ page }) => {
  const res = await page.goto('/this-page-does-not-exist/');
  expect(res?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveCount(1);
});
