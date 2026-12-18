/**
 * Phase 3 gate: each tier renders correctly when forced with ?tier=.
 * Checks the background mode (html[data-background]), the canvas and smooth
 * scrolling. Also: there is no motion toggle, because the background only
 * moves while the visitor scrolls.
 */
import { expect, test } from '@playwright/test';
import { MOBILE, gotoReady, skipLoader, waitForBackground } from './helpers';

const cases = [
  { tier: 'full', background: 'webgl', canvas: true, desktopScroll: 'lenis' },
  { tier: 'lite', background: 'css', canvas: false, desktopScroll: 'native' },
  // static: one frozen WebGL frame when WebGL2 exists (it does in Chrome).
  { tier: 'static', background: 'webgl', canvas: true, desktopScroll: 'native' },
] as const;

for (const c of cases) {
  test(`?tier=${c.tier} on desktop: background ${c.background}, scroll ${c.desktopScroll}, no motion toggle`, async ({ page, context }) => {
    await skipLoader(context);
    await gotoReady(page, '/', c.tier);
    await expect(page.locator('html')).toHaveAttribute('data-tier', c.tier);
    expect(await waitForBackground(page)).toBe(c.background);
    await expect(page.locator('.background__canvas')).toHaveCount(c.canvas ? 1 : 0);
    await expect(page.locator('[data-module="motion-toggle"]')).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-scroll', c.desktopScroll);
    const bgState = await page.locator('.background').getAttribute('data-mode');
    expect(bgState).toBe(c.background);
  });
}

test.describe('mobile (touch)', () => {
  test.use({ viewport: MOBILE, hasTouch: true, isMobile: true });

  test('?tier=full on a phone: WebGL background, native scroll (no Lenis on touch)', async ({ page, context }) => {
    await skipLoader(context);
    await gotoReady(page, '/', 'full');
    expect(await waitForBackground(page)).toBe('webgl');
    await expect(page.locator('html')).toHaveAttribute('data-scroll', 'native');
  });
});

test('the background is at rest unless the visitor scrolls', async ({ page, context }) => {
  await skipLoader(context);
  await gotoReady(page, '/', 'full');
  await waitForBackground(page);
  await page.addStyleTag({ content: 'main, nav, header, footer, [data-module] { visibility: hidden !important; }' });
  await page.waitForTimeout(1500); // canvas fade-in and any easing settle

  const clip = { x: 1240, y: 0, width: 200, height: 900 };
  const a = await page.screenshot({ clip });
  await page.waitForTimeout(700);
  const b = await page.screenshot({ clip });
  expect(a.equals(b), 'two frames 700 ms apart at rest are identical').toBe(true);

  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(150);
  const c = await page.screenshot({ clip });
  expect(c.equals(b), 'the background moves while scrolling').toBe(false);
});
