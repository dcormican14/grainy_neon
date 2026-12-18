/**
 * Launch checklist: "prefers-reduced-motion on: no movement, shader frozen,
 * content immediately visible".
 */
import { expect, test } from '@playwright/test';
import { VIEWPORTS, gotoReady, publicPages, waitForBackground } from './helpers';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(vpName, () => {
    test.use({ viewport });

    test('tier static, native scroll, content visible immediately, no glitch, background frozen', async ({ page, context }) => {
      await context.addInitScript(() => {
        const w = window as unknown as { __glitches: number; __bgStates: unknown[] };
        w.__glitches = 0;
        w.__bgStates = [];
        new MutationObserver((records) => {
          for (const r of records) if ((r.target as Element).hasAttribute?.('data-glitching')) w.__glitches++;
        }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-glitching'] });
        document.addEventListener('site:background-state', (e) => w.__bgStates.push((e as CustomEvent).detail));
      });

      for (const path of publicPages()) {
        await gotoReady(page, path);
        const mode = await waitForBackground(page);
        const state = await page.evaluate(() => {
          const html = document.documentElement;
          const hidden = [...document.querySelectorAll<HTMLElement>('[data-reveal]')]
            .filter((el) => getComputedStyle(el).opacity !== '1' || getComputedStyle(el).animationName !== 'none')
            .map((el) => el.className);
          return {
            tier: html.dataset.tier,
            scroll: html.dataset.scroll,
            lenis: html.classList.contains('lenis'),
            hidden,
          };
        });
        expect.soft(state.tier, `${path} tier`).toBe('static');
        expect.soft(state.scroll, `${path} data-scroll`).toBe('native');
        expect.soft(state.lenis, `${path} lenis class`).toBe(false);
        expect.soft(state.hidden, `${path} reveals already finished, without scrolling`).toEqual([]);
        expect.soft(['webgl', 'css'], `${path} background mode`).toContain(mode);

        // Hover the things that glitch on the full tier.
        for (const sel of ['[data-icon-rail-item]', '[data-project-title]']) {
          const el = page.locator(sel).first();
          if (await el.isVisible()) await el.hover();
        }

        // Frozen: two background-only screenshots 600 ms apart are identical.
        if (mode === 'webgl') {
          await page.waitForFunction(() => {
            const c = document.querySelector('.background__canvas');
            return !!c && getComputedStyle(c).opacity === '1';
          });
          const clip = { x: viewport.width - 120, y: 0, width: 120, height: 400 };
          const a = await page.screenshot({ clip });
          await page.waitForTimeout(600);
          const b = await page.screenshot({ clip });
          expect.soft(a.equals(b), `${path}: shader frame unchanged`).toBe(true);
        }

        // Counters are per page (the init script runs on every navigation).
        const { glitches, states } = await page.evaluate(() => {
          const w = window as unknown as { __glitches: number; __bgStates: { mode: string }[] };
          return { glitches: w.__glitches, states: w.__bgStates };
        });
        expect.soft(glitches, `${path}: glitch bursts under reduced motion`).toBe(0);
        for (const st of states) expect.soft(['frozen', 'css'], `${path}: background state`).toContain(st.mode);
      }
    });
  });
}
