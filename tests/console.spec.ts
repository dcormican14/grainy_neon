/**
 * No console errors (or uncaught exceptions) on any page, in any tier, on
 * both viewports, including a scroll through the whole page and a
 * cross-document view-transition navigation from home to a case study and back.
 */
import { expect, test } from '@playwright/test';
import { MOBILE, TIERS, VIEWPORTS, gotoReady, projectPaths, publicPages, trackConsole, waitForBackground } from './helpers';

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  for (const tier of TIERS) {
    test(`${vpName}, tier ${tier}: no console errors on any page`, async ({ browser }) => {
      const context = await browser.newContext({ viewport, hasTouch: viewport === MOBILE });
      const page = await context.newPage();
      const log = trackConsole(page);
      for (const path of publicPages()) {
        await gotoReady(page, path, tier);
        await waitForBackground(page);
        await page.evaluate(async () => {
          for (let y = 0; y < document.documentElement.scrollHeight; y += 500) {
            window.scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 30));
          }
          window.scrollTo(0, 0);
        });
      }
      if (log.warnings.length) {
        test.info().annotations.push({ type: 'console warnings', description: log.warnings.join('\n') });
      }
      expect(log.errors).toEqual([]);
      await context.close();
    });
  }
}

test('view transitions: home → case study → back, no errors, rail switches variant', async ({ page }) => {
  const log = trackConsole(page);
  await gotoReady(page, '/', 'full');
  const first = projectPaths()[0];
  const link = page.locator(`a[href="${first.replace(/\/$/, '')}"]`).first();
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await page.waitForURL(`**${first.replace(/\/$/, '')}**`);
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-ready'));
  await expect(page.locator('[data-module="icon-rail"]')).toHaveAttribute('data-variant', 'case-study');
  // The loader does not run again within the session.
  await expect(page.locator('html')).toHaveClass(/\bloaded\b/);
  await page.goBack();
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-ready'));
  await expect(page.locator('[data-module="icon-rail"]')).toHaveAttribute('data-variant', 'home');
  expect(log.errors).toEqual([]);
});
