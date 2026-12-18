/**
 * Layout rules that protect contrast and usability:
 * - Desktop: no small text (< 24 px, or < 18.66 px bold) extends past the end
 *   of grid column 9. Columns 10-12 carry the background glow (see
 *   src/core/background/README.md, "Quiet zone"). Checked at several widths,
 *   because the glow and the grid both scale.
 * - Phones: at the end of every page, nothing in <main> sits under the
 *   floating rail toggle or the motion toggle (the last element must be able
 *   to scroll clear of them).
 */
import { expect, test } from '@playwright/test';
import { publicPages, skipLoader } from './helpers';

for (const width of [768, 1024, 1280, 1440, 1920]) {
  test(`desktop ${width}px: small text stays in columns 1-9 on every page`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await skipLoader(context);
    const page = await context.newPage();
    for (const path of publicPages()) {
      await page.goto(`${path}?tier=static`, { waitUntil: 'load' });
      const offenders = await page.evaluate(() => {
        const end = document.querySelector('.background__probe-body')!.getBoundingClientRect().right;
        const out: string[] = [];
        const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = (n.textContent ?? '').trim();
          const el = n.parentElement;
          if (!text || !el || el.closest('.visually-hidden, [hidden]')) continue;
          const cs = getComputedStyle(el);
          if (cs.visibility !== 'visible') continue;
          const size = parseFloat(cs.fontSize);
          if (size >= 24 || (Number(cs.fontWeight) >= 700 && size >= 18.66)) continue;
          // Clip to scrolling/clipping ancestors (e.g. code blocks scroll horizontally).
          let clipRight = Infinity;
          for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
            const acs = getComputedStyle(a);
            if (acs.overflowX !== 'visible') clipRight = Math.min(clipRight, a.getBoundingClientRect().right);
          }
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) {
            if (r.width < 1) continue;
            const right = Math.min(r.right, clipRight);
            if (right > end + 1) {
              out.push(`${el.tagName.toLowerCase()}.${el.className || '-'} "${text.slice(0, 32)}" ${size}px ends ${Math.round(right - end)} px past column 9`);
              break;
            }
          }
        }
        return out;
      });
      expect.soft(offenders, path).toEqual([]);
    }
    await context.close();
  });
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]) {
  test(`phone ${viewport.width}x${viewport.height}: the end of every page scrolls clear of the floating controls`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, hasTouch: true });
    await skipLoader(context);
    const page = await context.newPage();
    for (const path of publicPages()) {
      await page.goto(`${path}?tier=full`, { waitUntil: 'load' });
      await page.waitForFunction(() => !!document.documentElement.dataset.background);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForFunction(() => Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 1);
      const covered = await page.evaluate(() => {
        const controls = [...document.querySelectorAll<HTMLElement>('[data-icon-rail-toggle]')].filter(
          (c) => getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().width > 0,
        );
        const out: string[] = [];
        const items = document.querySelectorAll('main a, main button, main input, main textarea, main p, main h1, main h2, main h3, main h4, main li, main dd, main dt');
        for (const c of controls) {
          const r = c.getBoundingClientRect();
          for (const el of items) {
            if (el.closest('.visually-hidden')) continue;
            const range = document.createRange();
            range.selectNodeContents(el);
            const hit = [...range.getClientRects()].some((t) => t.width >= 2 && t.right > r.left && t.left < r.right && t.bottom > r.top && t.top < r.bottom);
            if (hit) out.push(`${c.className.split(' ')[0]} covers ${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 32)}"`);
          }
        }
        return [...new Set(out)];
      });
      expect.soft(covered, path).toEqual([]);
    }
    await context.close();
  });
}
