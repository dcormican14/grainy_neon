/**
 * Phase 4 gate: the loader never exceeds 2.5 s and never shows on repeat visits.
 * Times are performance.now() values, i.e. milliseconds since navigation start.
 */
import { expect, test } from '@playwright/test';

/** The loader's hard cap (src/modules/Loader/loader.ts CAP_MS). */
const CAP_MS = 2500;
/** setTimeout may fire a little late on a loaded test machine. */
const TIMER_SLACK_MS = 100;

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    const w = window as unknown as { __loader: Record<string, number | string | null> };
    w.__loader = { readyAt: null, hiddenAt: null, displayAtDomReady: null };
    new MutationObserver(() => {
      const html = document.documentElement;
      if (w.__loader.readyAt === null && html.hasAttribute('data-ready')) w.__loader.readyAt = performance.now();
      const l = document.querySelector('[data-module="loader"]');
      if (w.__loader.hiddenAt === null && l && getComputedStyle(l).display === 'none' && document.readyState !== 'loading') {
        w.__loader.hiddenAt = performance.now();
      }
    }).observe(document, { subtree: true, attributes: true, childList: true });
    document.addEventListener('DOMContentLoaded', () => {
      const l = document.querySelector('[data-module="loader"]');
      w.__loader.displayAtDomReady = l ? getComputedStyle(l).display : 'absent';
    });
  });
});

for (const tier of ['full', 'lite', 'static'] as const) {
  test(`tier ${tier}: first visit shows the loader and it is gone (display: none, data-ready) by ${CAP_MS} ms`, async ({ page }) => {
    await page.goto(`/?tier=${tier}`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-ready'), null, { timeout: CAP_MS + 2000 });
    await expect(page.locator('[data-module="loader"]')).toHaveCSS('display', 'none');
    const t = await page.evaluate(() => (window as unknown as { __loader: Record<string, number | string | null> }).__loader);
    expect(t.displayAtDomReady, 'the loader is shown on a first visit').not.toBe('none');
    expect(t.readyAt as number).toBeLessThanOrEqual(CAP_MS + TIMER_SLACK_MS);
    test.info().annotations.push({ type: 'loader', description: `tier ${tier}: data-ready at ${Math.round(t.readyAt as number)} ms` });
    expect(await page.evaluate(() => sessionStorage.getItem('gn:loaded'))).toBe('1');
  });
}

test('repeat visit in the same session: no loader on reload or on another page', async ({ page }) => {
  await page.goto('/?tier=full', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-ready'));

  for (const path of ['/?tier=full', '/resume/?tier=full']) {
    if (path === '/?tier=full') await page.reload({ waitUntil: 'load' });
    else await page.goto(path, { waitUntil: 'load' });
    const t = await page.evaluate(() => (window as unknown as { __loader: Record<string, number | string | null> }).__loader);
    expect(t.displayAtDomReady, `${path}: loader hidden from the first paint`).toBe('none');
    await expect(page.locator('html')).toHaveClass(/\bloaded\b/);
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-ready'));
    const readyAt = await page.evaluate(() => (window as unknown as { __loader: { readyAt: number } }).__loader.readyAt);
    expect(readyAt, `${path}: ready right after DOMContentLoaded`).toBeLessThan(1500);
  }
});
