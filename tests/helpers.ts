/**
 * Shared helpers for the launch-checklist suite (see playwright.config.ts).
 * Every test runs against the built `dist/`, served by scripts/serve-dist.mjs.
 */
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, ConsoleMessage, Page } from '@playwright/test';

export const INK = 'rgb(21, 20, 19)';
export const TIERS = ['full', 'lite', 'static'] as const;
export type Tier = (typeof TIERS)[number];

export const DESKTOP = { width: 1440, height: 900 };
export const MOBILE = { width: 390, height: 844 };
export const VIEWPORTS = { desktop: DESKTOP, mobile: MOBILE } as const;

/** Project case-study paths, read from the build so new projects are covered automatically. */
export function projectPaths(): string[] {
  const dir = join(process.cwd(), 'dist', 'projects');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'index.html')))
    .map((d) => `/projects/${d.name}/`);
}

/** Every public page. The 404 page is requested at /404.html (status 200) to keep console output clean. */
export function publicPages(): string[] {
  return ['/', ...projectPaths(), '/resume/', '/404.html'];
}

export function withTier(path: string, tier?: Tier): string {
  if (!tier) return path;
  return `${path}${path.includes('?') ? '&' : '?'}tier=${tier}`;
}

/** Repeat-visit behaviour: the loader never shows. Saves ~0.6–2.5 s per navigation. */
export async function skipLoader(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    try {
      sessionStorage.setItem('gn:loaded', '1');
    } catch {
      /* ignore */
    }
  });
}

/** Navigate and wait until the shell reports ready (JS on). */
export async function gotoReady(page: Page, path: string, tier?: Tier): Promise<void> {
  await page.goto(withTier(path, tier), { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-ready'), null, { timeout: 8000 });
}

/** Wait until core/background has decided on a mode (webgl or css). */
export async function waitForBackground(page: Page): Promise<string> {
  await page.waitForFunction(() => !!document.documentElement.dataset.background, null, { timeout: 10000 });
  return page.evaluate(() => document.documentElement.dataset.background ?? '');
}

/**
 * Collects console errors and uncaught exceptions. Warnings are collected
 * separately (reported, not failed).
 */
export function trackConsole(page: Page) {
  const errors: string[] = [];
  const warnings: string[] = [];
  page.on('console', (msg: ConsoleMessage) => {
    const where = msg.location()?.url ?? '';
    if (msg.type() === 'error') errors.push(`${msg.text()} @ ${where}`);
    else if (msg.type() === 'warning') warnings.push(`${msg.text()} @ ${where}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return { errors, warnings };
}

/**
 * Inject a stylesheet without page.addStyleTag(), which waits for a load event
 * that never fires when JavaScript is disabled. page.evaluate() works either way.
 */
export async function injectStyle(page: Page, css: string): Promise<void> {
  await page.evaluate((text) => {
    const s = document.createElement('style');
    s.dataset.testStyle = '';
    s.textContent = text;
    document.head.append(s);
  }, css);
}

export async function removeInjectedStyles(page: Page): Promise<void> {
  await page.evaluate(() => document.querySelectorAll('style[data-test-style]').forEach((s) => s.remove()));
}

/** Wait for two animation frames (layout and paint settled after a change). */
export async function frames(page: Page, n = 2): Promise<void> {
  await page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        let left = count;
        const step = () => (--left <= 0 ? resolve() : requestAnimationFrame(step));
        requestAnimationFrame(step);
      }),
    n,
  );
}
