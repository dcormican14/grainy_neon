/**
 * Launch checklist, Web Inspector items, checked in Chrome:
 * - no transparent position: fixed element touches a viewport edge across
 *   >= 70% of the width (Safari would sample it as a bar tint);
 * - nothing fixed sits inside a transformed (or otherwise containing-block-
 *   creating) ancestor;
 * - overlays (loader, mobile rail panel) end at display: none when closed.
 * The checks run at the top, mid-page and at the bottom of every page.
 */
import { expect, test, type Page } from '@playwright/test';
import { MOBILE, VIEWPORTS, gotoReady, publicPages, skipLoader, waitForBackground, type Tier } from './helpers';

type Finding = { rule: string; el: string; detail: string };

async function auditFixed(page: Page): Promise<Finding[]> {
  return page.evaluate(() => {
    const out: { rule: string; el: string; detail: string }[] = [];
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const describe = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`;
    const alpha = (c: string) => {
      if (c === 'transparent') return 0;
      const m = /rgba?\(([^)]+)\)/.exec(c);
      if (!m) return 1;
      const parts = m[1].split(/[\s,/]+/).filter(Boolean);
      return parts.length === 4 ? Number(parts[3]) : 1;
    };
    const createsContainingBlock = (cs: CSSStyleDeclaration) =>
      cs.transform !== 'none' ||
      cs.translate !== 'none' ||
      cs.scale !== 'none' ||
      cs.rotate !== 'none' ||
      cs.perspective !== 'none' ||
      cs.filter !== 'none' ||
      cs.backdropFilter !== 'none' ||
      /\b(paint|layout|strict|content)\b/.test(cs.contain) ||
      /\b(transform|perspective|filter)\b/.test(cs.willChange) ||
      cs.containerType === 'size' ||
      cs.containerType === 'inline-size';

    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;

      const touches = r.top <= 0.5 || r.bottom >= vh - 0.5 || r.left <= 0.5 || r.right >= vw - 0.5;
      const wide = r.width >= vw * 0.7;
      if (touches && wide && alpha(cs.backgroundColor) < 1 && cs.visibility !== 'hidden') {
        out.push({ rule: 'transparent-fixed-edge', el: describe(el), detail: `${cs.backgroundColor} ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)},${Math.round(r.top)}` });
      }

      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const acs = getComputedStyle(a);
        if (createsContainingBlock(acs)) {
          out.push({ rule: 'fixed-in-transformed-ancestor', el: describe(el), detail: `ancestor ${describe(a)} (transform ${acs.transform}, filter ${acs.filter}, contain ${acs.contain}, will-change ${acs.willChange})` });
          break;
        }
      }
    }
    return out;
  });
}

async function scrollTo(page: Page, fraction: number) {
  await page.evaluate((f) => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.round(max * f));
  }, fraction);
  await page.waitForFunction(
    (f) => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      return Math.abs(window.scrollY - Math.round(max * f)) < 2;
    },
    fraction,
  );
}

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  for (const tier of ['full', 'lite'] as Tier[]) {
    test(`${vpName}, tier ${tier}: fixed elements are opaque at the edges and never inside a transformed ancestor`, async ({ browser }) => {
      const context = await browser.newContext({ viewport, hasTouch: viewport === MOBILE });
      await skipLoader(context);
      const page = await context.newPage();
      for (const path of publicPages()) {
        await gotoReady(page, path, tier);
        await waitForBackground(page);
        for (const f of [0, 0.5, 1]) {
          await scrollTo(page, f);
          const findings = await auditFixed(page);
          expect.soft(findings, `${path} at ${f * 100}% scroll`).toEqual([]);
        }
      }
      await context.close();
    });
  }
}

test('the loader ends at display: none, opaque --ink while shown', async ({ page }) => {
  await page.goto('/?tier=full', { waitUntil: 'domcontentloaded' });
  const shown = await page.evaluate(() => {
    const l = document.querySelector<HTMLElement>('[data-module="loader"]');
    return l ? { display: getComputedStyle(l).display, bg: getComputedStyle(l).backgroundColor } : null;
  });
  expect(shown).not.toBeNull();
  if (shown && shown.display !== 'none') expect(shown.bg).toBe('rgb(21, 20, 19)');
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-ready'));
  await expect(page.locator('[data-module="loader"]')).toHaveCSS('display', 'none');
});

test.describe('mobile rail panel', () => {
  test.use({ viewport: MOBILE, hasTouch: true });

  test('opens opaque, closes with Escape, an outside tap and a selection; display: none when closed', async ({ page, context }) => {
    await skipLoader(context);
    await gotoReady(page, '/', 'full');
    const toggle = page.locator('[data-icon-rail-toggle]');
    const panel = page.locator('[data-icon-rail-panel]');

    await expect(panel).toHaveCSS('display', 'none');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    // Open → opaque ink, narrow (< 70% of the width), aria-expanded.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).not.toHaveCSS('display', 'none');
    await expect(panel).toHaveCSS('background-color', 'rgb(21, 20, 19)');
    const box = await panel.boundingBox();
    expect(box!.width).toBeLessThan(MOBILE.width * 0.7);
    expect(await auditFixed(page)).toEqual([]);

    // Escape closes it and returns focus to the toggle.
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCSS('display', 'none');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();

    // Outside tap closes it.
    await toggle.click();
    await expect(panel).not.toHaveCSS('display', 'none');
    await page.mouse.click(MOBILE.width - 40, 200);
    await expect(panel).toHaveCSS('display', 'none');

    // A selection closes it and scrolls to the section.
    await toggle.click();
    await panel.locator('[data-target="projects"]').click();
    await expect(panel).toHaveCSS('display', 'none');
    await page.waitForFunction(() => {
      const r = document.getElementById('projects')!.getBoundingClientRect();
      return Math.abs(r.top) < window.innerHeight / 2;
    });
  });
});
