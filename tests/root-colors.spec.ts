/**
 * Launch checklist: "html and body compute to #151413" (the Safari bar colour),
 * on every page, both viewports, every tier, and with JavaScript disabled.
 * Also checks that the fixed background still paints over body's opaque
 * background (base.css: body { isolation: isolate }).
 */
import { expect, test } from '@playwright/test';
import { INK, TIERS, VIEWPORTS, injectStyle, publicPages, skipLoader, waitForBackground, withTier } from './helpers';

const readRoots = () => ({
  html: getComputedStyle(document.documentElement).backgroundColor,
  body: getComputedStyle(document.body).backgroundColor,
  wrapper: getComputedStyle(document.querySelector('.background')!).backgroundColor,
  isolation: getComputedStyle(document.body).isolation,
});

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(`root colours, ${vpName}`, () => {
    test.use({ viewport });

    for (const tier of TIERS) {
      test(`tier ${tier}: html, body and the background wrapper are --ink on every page`, async ({ page, context }) => {
        await skipLoader(context);
        for (const path of publicPages()) {
          await page.goto(withTier(path, tier), { waitUntil: 'load' });
          const before = await page.evaluate(readRoots);
          await waitForBackground(page);
          const after = await page.evaluate(readRoots);
          for (const roots of [before, after]) {
            expect.soft(roots.html, `${path} html`).toBe(INK);
            expect.soft(roots.body, `${path} body`).toBe(INK);
            expect.soft(roots.wrapper, `${path} .background`).toBe(INK);
            expect.soft(roots.isolation, `${path} body isolation`).toBe('isolate');
          }
        }
      });
    }

    test('JavaScript disabled: html, body and the background wrapper are --ink on every page', async ({ browser }) => {
      const context = await browser.newContext({ viewport, javaScriptEnabled: false });
      const page = await context.newPage();
      for (const path of publicPages()) {
        await page.goto(path, { waitUntil: 'load' });
        const roots = await page.evaluate(readRoots);
        expect.soft(roots.html, `${path} html`).toBe(INK);
        expect.soft(roots.body, `${path} body`).toBe(INK);
        expect.soft(roots.wrapper, `${path} .background`).toBe(INK);
      }
      await context.close();
    });
  });
}

test.describe('the background paints behind the content', () => {
  for (const tier of ['full', 'lite'] as const) {
    test(`tier ${tier}: the glow region is lit on every page (desktop)`, async ({ page, context }) => {
      await skipLoader(context);
      for (const path of publicPages()) {
        await page.goto(withTier(path, tier), { waitUntil: 'load' });
        const mode = await waitForBackground(page);
        if (mode === 'webgl') {
          await page.waitForFunction(() => {
            const c = document.querySelector('.background__canvas');
            return !!c && getComputedStyle(c).opacity === '1';
          });
        }
        // Hide everything except the background, then look at the right edge
        // (columns 10-12): if body painted over the z-index -1 layer, it would be flat ink.
        await injectStyle(page, 'body > :not(.background) { visibility: hidden !important; }');
        const shot = await page.screenshot({ clip: { x: 1240, y: 0, width: 200, height: 900 } });
        const maxChannel = await page.evaluate(async (b64) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          const x = c.getContext('2d')!;
          x.drawImage(img, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data;
          let max = 0;
          for (let i = 0; i < d.length; i += 4) max = Math.max(max, d[i], d[i + 1], d[i + 2]);
          return max;
        }, shot.toString('base64'));
        // Ink is rgb(21, 20, 19); the glow reaches well above 80 in some channel.
        expect.soft(maxChannel, `${path}: brightest channel at the right edge`).toBeGreaterThan(80);
      }
    });
  }
});
