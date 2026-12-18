/**
 * Launch checklist: "Keyboard only: skip link, rail, every link and the form".
 */
import { expect, test, type Page } from '@playwright/test';
import { MOBILE, gotoReady, publicPages, skipLoader } from './helpers';

/** Identify the focused element; also reports whether it draws a visible focus indicator. */
const focusInfo = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const cs = getComputedStyle(el);
    const ring = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2;
    const shadow = cs.boxShadow !== 'none';
    if (!el.dataset.kbId) el.dataset.kbId = String(Math.random()).slice(2);
    return {
      id: el.dataset.kbId,
      tag: el.tagName.toLowerCase(),
      label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40),
      visibleFocus: ring || shadow,
      outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
    };
  });

/** Every element that should be keyboard reachable on the page right now. */
const expectedFocusables = (page: Page) =>
  page.evaluate(() => {
    const sel = 'a[href], button, input, textarea, select, [tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll<HTMLElement>(sel)]
      .filter((el) => !el.closest('[hidden], [inert]') && !(el as HTMLButtonElement).disabled)
      .filter((el) => {
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') return false;
        // The skip link is visually hidden until focused, but it is reachable.
        if (el.classList.contains('skip-link')) return true;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })
      .filter((el) => {
        // Closed popovers (the mobile rail panel) are not reachable until opened.
        const pop = el.closest('[popover]');
        return !pop || pop.matches(':popover-open') || getComputedStyle(pop).display !== 'none';
      })
      .map((el) => {
        if (!el.dataset.kbId) el.dataset.kbId = String(Math.random()).slice(2);
        return { id: el.dataset.kbId, label: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40) };
      });
  });

async function tabThroughPage(page: Page, max = 250) {
  const seen = new Map<string, NonNullable<Awaited<ReturnType<typeof focusInfo>>>>();
  const order: string[] = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const info = await focusInfo(page);
    if (!info) break; // focus left the document (wrapped to the browser UI)
    if (seen.has(info.id)) break;
    seen.set(info.id, info);
    order.push(info.id);
  }
  return { seen, order };
}

test.describe('desktop keyboard', () => {
  test('the skip link is the first Tab stop and moves focus to main', async ({ page, context }) => {
    await skipLoader(context);
    await gotoReady(page, '/', 'full');
    await page.keyboard.press('Tab');
    await expect(page.locator('.skip-link')).toBeFocused();
    await expect(page.locator('.skip-link')).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  for (const path of publicPages()) {
    test(`${path}: every link and control is reachable with Tab and shows a focus ring`, async ({ page, context }) => {
      await skipLoader(context);
      await gotoReady(page, path, 'full');
      await page.locator('body').focus();
      const expected = await expectedFocusables(page);
      const { seen } = await tabThroughPage(page, expected.length + 20);
      const missing = expected.filter((e) => !seen.has(e.id)).map((e) => e.label);
      expect(missing, 'focusable elements never reached with Tab').toEqual([]);
      const noRing = [...seen.values()].filter((f) => !f.visibleFocus).map((f) => `${f.tag} "${f.label}" (${f.outline})`);
      expect(noRing, 'focused elements without a visible focus indicator').toEqual([]);
    });
  }

  test('rail: Enter on an item scrolls to its section and updates aria-current', async ({ page, context }) => {
    await skipLoader(context);
    await gotoReady(page, '/', 'full');
    const about = page.locator('[data-icon-rail-item][data-target="about"]');
    // Tab to the About rail item (skip link, Home, About).
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      if (await about.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(about).toBeFocused();
    const ring = await about.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(ring).not.toBe('none');
    await page.keyboard.press('Enter');
    await expect(about).toHaveAttribute('aria-current', 'true');
    await page.waitForFunction(() => Math.abs(document.getElementById('about')!.getBoundingClientRect().top) < 80);
    // Focus moves to the section heading (core/scroll).
    await expect(page.locator('#about-title')).toBeFocused();
  });

  test('the contact form can be filled and submitted with the keyboard', async ({ page, context }) => {
    await skipLoader(context);
    await context.addInitScript(() => {
      const w = window as unknown as { __submits: number };
      w.__submits = 0;
      document.addEventListener('submit', () => w.__submits++, true);
    });
    await gotoReady(page, '/', 'full');
    const name = page.locator('[data-contact-form] input[name="name"]');
    await name.focus();
    await page.keyboard.type('Ada Lovelace');
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-contact-form] input[name="email"]')).toBeFocused();
    await page.keyboard.type('ada@example.com');
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-contact-form] textarea[name="message"]')).toBeFocused();
    await page.keyboard.type('Hello from a keyboard-only test.');
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-submit]')).toBeFocused();
    await page.keyboard.press('Enter');
    // No formEndpoint: the mailto fallback runs and reports in the status line.
    await expect(page.locator('[data-form-status]')).not.toBeEmpty();
    expect(await page.evaluate(() => (window as unknown as { __submits: number }).__submits)).toBe(1);
  });
});

test.describe('mobile keyboard', () => {
  test.use({ viewport: MOBILE });

  test('the rail toggle opens the panel with the keyboard and Escape closes it', async ({ page, context }) => {
    await skipLoader(context);
    await gotoReady(page, '/', 'full');
    const toggle = page.locator('[data-icon-rail-toggle]');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    // Focus moves into the panel (first item).
    await expect(page.locator('[data-icon-rail-panel] [data-icon-rail-link]').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
  });
});
