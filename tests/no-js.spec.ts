/**
 * Launch checklist: "JavaScript disabled: full content, CSS background, no loader".
 * Note: page.addStyleTag() hangs without JS; these tests only read state.
 */
import { expect, test } from '@playwright/test';
import { VIEWPORTS, publicPages } from './helpers';

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  test(`${vpName}: every page shows all content, the CSS background and no loader`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, javaScriptEnabled: false });
    const page = await context.newPage();
    for (const path of publicPages()) {
      await page.goto(path, { waitUntil: 'load' });
      const state = await page.evaluate(() => {
        const html = document.documentElement;
        const loader = document.querySelector('[data-module="loader"]');
        const bg = document.querySelector<HTMLElement>('.background');
        const layer0 = document.querySelector('.background__layer--0');
        const hiddenReveals = [...document.querySelectorAll<HTMLElement>('[data-reveal]')]
          .filter((el) => getComputedStyle(el).opacity !== '1' || getComputedStyle(el).visibility === 'hidden')
          .map((el) => el.className || el.tagName);
        // Content inside main that is invisible for any reason other than visually-hidden.
        const transparent = [...document.querySelectorAll<HTMLElement>('main *')]
          .filter((el) => !el.closest('.visually-hidden, [hidden], .skip-link'))
          .filter((el) => Number(getComputedStyle(el).opacity) < 1)
          .map((el) => el.className || el.tagName);
        return {
          js: html.classList.contains('js'),
          tier: html.getAttribute('data-tier'),
          loaderDisplay: loader ? getComputedStyle(loader).display : 'absent',
          bgDisplay: bg ? getComputedStyle(bg).display : 'absent',
          bgRect: bg ? bg.getBoundingClientRect().height : 0,
          layer0: layer0 ? getComputedStyle(layer0).opacity : 'absent',
          fallbackVisibility: getComputedStyle(document.querySelector('.background__fallback')!).visibility,
          canvas: !!document.querySelector('.background__canvas'),
          hiddenReveals,
          transparent,
        };
      });
      expect.soft(state.js, `${path}: html.js`).toBe(false);
      expect.soft(state.tier, `${path}: data-tier`).toBeNull();
      expect.soft(state.loaderDisplay, `${path}: loader`).toBe('none');
      expect.soft(state.bgDisplay, `${path}: background`).not.toBe('none');
      expect.soft(state.bgRect, `${path}: background height`).toBeGreaterThan(0);
      expect.soft(state.layer0, `${path}: CSS colorway 0`).toBe('1');
      expect.soft(state.fallbackVisibility, `${path}: CSS layer`).toBe('visible');
      expect.soft(state.canvas, `${path}: no canvas`).toBe(false);
      expect.soft(state.hiddenReveals, `${path}: [data-reveal] at opacity 1`).toEqual([]);
      expect.soft(state.transparent, `${path}: nothing in main below opacity 1`).toEqual([]);
    }
    await context.close();
  });
}

test('the contact form falls back to a mailto: action without JS', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/', { waitUntil: 'load' });
  const form = page.locator('[data-contact-form]');
  await expect(form).toHaveAttribute('action', /^mailto:/);
  await expect(form).toHaveAttribute('method', /post/i);
  await expect(form).toHaveAttribute('enctype', 'text/plain');
  // The copy-email button needs JS, so it stays hidden; the address itself is a link.
  await expect(page.locator('[data-copy-email]')).toBeHidden();
  await expect(page.locator('#contact a[href^="mailto:"]').first()).toBeVisible();
  await context.close();
});
