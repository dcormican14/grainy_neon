/**
 * Loader behaviour.
 *
 * Waits for: fonts (`document.fonts`), the background (`html[data-background]`
 * or `site:background-ready`) and any `img[data-loader-wait]` decode. It stays
 * at least MIN_MS and is completely gone by CAP_MS, both measured from
 * navigation start (`performance.now()`). The exit starts no later than
 * CAP_MS minus the exit duration, so the dissolve itself fits under the cap.
 *
 * On exit: grain dissolve (or a 200 ms fade for reduced motion / static tier)
 * → `hidden` (display: none, so Safari drops the overlay's bar tint)
 * → sessionStorage `gn:loaded` → `data-ready` on <html> → `site:ready`.
 * Repeat visits (`html.loaded`) skip straight to `data-ready` + `site:ready`
 * on DOMContentLoaded.
 */
import { glitch } from '../../core/motion/glitch';
import { LOADED_STORAGE_KEY } from '../../core/capabilities';

const SELECTOR = '[data-module="loader"]';
export const MIN_MS = 600;
export const CAP_MS = 2500;
const QUIET_FALLBACK_MS = 200;
const DISSOLVE_FALLBACK_MS = 500;

export function initLoader(): void {
  const html = document.documentElement;
  const loader = document.querySelector<HTMLElement>(SELECTOR);

  if (!loader || html.classList.contains('loaded') || loader.hidden) {
    if (loader) loader.hidden = true;
    onDomReady(markReady);
    return;
  }

  const quiet = html.dataset.tier === 'static' || !html.dataset.tier || prefersReducedMotion();
  const exitMs = quiet
    ? readMs(loader, '--loader-quiet-duration', QUIET_FALLBACK_MS)
    : readMs(loader, '--loader-duration', DISSOLVE_FALLBACK_MS);

  let leaving = false;
  let finished = false;

  const finish = (): void => {
    if (finished) return;
    finished = true;
    loader.hidden = true;
    loader.classList.remove('loader--dissolve', 'loader--fade');
    try {
      sessionStorage.setItem(LOADED_STORAGE_KEY, '1');
    } catch {
      /* storage blocked: the loader simply shows again next time */
    }
    markReady();
  };

  // Hard cap: whatever else happens, the loader is gone at CAP_MS.
  const elapsed = performance.now();
  if (elapsed >= CAP_MS) {
    finish();
    return;
  }
  window.setTimeout(finish, CAP_MS - elapsed);

  /* --------------------------------------------------------------- signals */

  const signalEl = (id: string) => loader.querySelector<HTMLElement>(`[data-loader-signal="${id}"]`);

  const tick = (id: string): void => {
    const el = signalEl(id);
    if (!el || el.dataset.state === 'done' || leaving) return;
    el.dataset.state = 'done';
    const label = el.querySelector<HTMLElement>('[data-loader-signal-label]');
    if (!quiet && label) void glitch(label, { duration: 160 });
  };

  const fonts = (async () => {
    try {
      if (document.fonts) {
        await Promise.all([document.fonts.load('900 1em Figtree'), document.fonts.ready]);
      }
    } catch {
      /* a failed font still counts as settled */
    }
    tick('fonts');
  })();

  const background = new Promise<void>((resolve) => {
    if (html.dataset.background) {
      resolve();
      return;
    }
    document.addEventListener('site:background-ready', () => resolve(), { once: true });
  }).then(() => tick('shader'));

  const images = Array.from(document.querySelectorAll<HTMLImageElement>('img[data-loader-wait]'));
  const assets = Promise.all(images.map((img) => img.decode().catch(() => undefined))).then(() => tick('assets'));

  const allReady = Promise.all([fonts, background, assets]);
  const minimum = delay(MIN_MS - performance.now());
  const latestStart = delay(CAP_MS - exitMs - performance.now());

  void Promise.race([Promise.all([allReady, minimum]), latestStart]).then(leave);

  /* ------------------------------------------------------------------ exit */

  function leave(): void {
    if (leaving || finished) return;
    leaving = true;

    for (const el of loader!.querySelectorAll<HTMLElement>('[data-loader-signal][data-state="pending"]')) {
      el.dataset.state = 'skipped';
    }
    const status = loader!.querySelector<HTMLElement>('[data-loader-status]');
    if (status) status.textContent = 'ready';
    loader!.dataset.phase = 'exit';

    const remaining = CAP_MS - performance.now();
    if (remaining <= 0) {
      finish();
      return;
    }

    loader!.classList.add(quiet ? 'loader--fade' : 'loader--dissolve');
    if (!quiet) {
      const name = loader!.querySelector<HTMLElement>('[data-loader-name]');
      if (name) void glitch(name);
    }

    loader!.addEventListener(
      'animationend',
      (event) => {
        if (event.target === loader && /^loader-(dissolve|fade)/.test(event.animationName)) finish();
      },
    );
    // If animationend never arrives (hidden tab, unsupported mask), finish on time.
    window.setTimeout(finish, Math.min(exitMs + 50, remaining));
  }
}

/** Sets `data-ready` on <html> and dispatches `site:ready`, once. */
function markReady(): void {
  const html = document.documentElement;
  if (html.hasAttribute('data-ready')) return;
  html.setAttribute('data-ready', '');
  document.dispatchEvent(new CustomEvent('site:ready'));
}

/**
 * Runs `fn` on DOMContentLoaded, so every module script has registered its
 * `site:ready` listener first. Module scripts run before DOMContentLoaded, so
 * listening is safe; `load` is a belt-and-braces fallback (fn is idempotent).
 */
function onDomReady(fn: () => void): void {
  if (document.readyState === 'complete') {
    fn();
    return;
  }
  document.addEventListener('DOMContentLoaded', fn, { once: true });
  window.addEventListener('load', fn, { once: true });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, Math.max(0, ms)));
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Reads a time custom property (`500ms` / `0.5s`) from an element. */
function readMs(el: Element, property: string, fallback: number): number {
  const raw = getComputedStyle(el).getPropertyValue(property).trim();
  const value = parseFloat(raw);
  if (!Number.isFinite(value)) return fallback;
  return raw.endsWith('ms') ? value : raw.endsWith('s') ? value * 1000 : fallback;
}
