/**
 * WCAG 2.3.1 safety: at most 2 glitch bursts in any 1 s window, page-wide,
 * even when a visitor sweeps the pointer over everything that can glitch.
 * Spies on the data-glitching attribute that core/motion's glitch() toggles.
 */
import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

test('no more than 2 glitch bursts per second, even under a hover storm', async ({ page, context }) => {
  await context.addInitScript(() => {
    const w = window as unknown as { __bursts: number[] };
    w.__bursts = [];
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as Element;
        if (r.oldValue === null && el.hasAttribute('data-glitching')) w.__bursts.push(performance.now());
      }
    }).observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-glitching'] });
  });
  // First visit: the loader exit and the hero name glitch are part of the run.
  await gotoReady(page, '/', 'full');

  const targets = page.locator('[data-icon-rail-item], [data-project-title], .case-study__next a');
  const count = await targets.count();
  const deadline = Date.now() + 3000;
  for (let round = 0; Date.now() < deadline; round++) {
    for (let i = 0; i < count && Date.now() < deadline; i++) {
      const el = targets.nth(i);
      if (!(await el.isVisible())) continue;
      const box = await el.boundingBox();
      if (!box || box.y < 0 || box.y > 900) continue;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.move(box.x + box.width + 300, box.y + box.height / 2);
    }
    if (round % 2 === 1) await page.evaluate(() => window.scrollBy(0, 700));
  }
  await page.waitForTimeout(300); // let the last burst finish

  const bursts = await page.evaluate(() => (window as unknown as { __bursts: number[] }).__bursts);
  let worst = 0;
  for (let i = 0; i < bursts.length; i++) {
    const inWindow = bursts.filter((t) => t >= bursts[i] && t < bursts[i] + 1000).length;
    worst = Math.max(worst, inWindow);
  }
  test.info().annotations.push({ type: 'glitch', description: `${bursts.length} bursts, worst 1 s window: ${worst}` });
  expect(bursts.length, 'the hover storm triggered glitches at all').toBeGreaterThan(0);
  expect(worst, 'bursts in the worst 1 s window').toBeLessThanOrEqual(2);
});

test('section headings appear through a glitch burst as they scroll into view (full tier)', async ({ page, context }) => {
  await context.addInitScript(() => {
    const w = window as unknown as { __glitched: string[] };
    w.__glitched = [];
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement;
        if (r.oldValue === null && el.hasAttribute('data-glitching') && el.matches('[data-reveal="glitch"]')) w.__glitched.push(el.id);
      }
    }).observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-glitching'] });
  });
  await gotoReady(page, '/', 'full');

  const headings = page.locator('[data-reveal="glitch"]');
  const ids = await headings.evaluateAll((els) => els.map((el) => el.id));
  expect(ids.length, 'headings with the glitch reveal').toBeGreaterThan(0);
  // Below the fold, still hidden.
  await expect(headings.last()).toHaveCSS('opacity', '0');
  await page.waitForTimeout(1100); // let the loader/hero bursts leave the 1 s rate-limit window

  for (let i = 0; i < ids.length; i++) {
    await headings.nth(i).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(headings.nth(i)).toHaveAttribute('data-revealed', '');
    await expect(headings.nth(i)).toHaveCSS('opacity', '1');
    await page.waitForTimeout(550); // stay under the 2-per-second limit so every burst runs
  }

  const glitched = await page.evaluate(() => (window as unknown as { __glitched: string[] }).__glitched);
  expect(glitched, 'each heading glitched once').toEqual(ids);
});
