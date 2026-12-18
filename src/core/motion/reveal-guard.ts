/**
 * Reveal guard: makes sure no [data-reveal] element can end up stuck
 * part-revealed.
 *
 * A scroll-driven reveal only completes if the page can scroll far enough to
 * reach the end of its animation-range. The default dissolve ends at
 * `entry 100%` (the element has fully entered), which is always reachable.
 * Longer ranges (a custom --reveal-range such as `cover 35%`) may not be for an
 * element near the very end of a page (a short last section). For those, this
 * script sets `--reveal-range: entry 0% entry 100%` inline, so the reveal
 * finishes as the element enters instead.
 *
 * It runs once after load and again (debounced) when the page height or the
 * viewport changes. Cost: one layout read per revealed element per run.
 */

const RANGE_RE = /^(cover|contain|entry|exit|entry-crossing|exit-crossing)\s+(-?[\d.]+)%$/;
const SAFE_RANGE = 'entry 0% entry 100%';
const GUARD_ATTR = 'data-reveal-guarded';

let started = false;

function rangeEndScroll(el: HTMLElement, viewport: number): number | null {
  const end = getComputedStyle(el).animationRangeEnd?.trim();
  const match = end ? RANGE_RE.exec(end) : null;
  if (!match) return null;
  const [, name, pct] = match;
  const p = Number(pct) / 100;
  const rect = el.getBoundingClientRect();
  const top = rect.top + window.scrollY;
  const h = rect.height;
  const enter = top - viewport; // scrollY at which the element's top meets the viewport bottom
  switch (name) {
    case 'cover':
      return enter + p * (viewport + h);
    case 'entry':
    case 'entry-crossing':
      return enter + p * Math.min(h, viewport);
    case 'contain':
      return enter + Math.min(h, viewport) + p * Math.abs(viewport - h);
    default:
      return enter + Math.min(h, viewport); // exit ranges start after entry
  }
}

function check(): void {
  const viewport = window.innerHeight;
  const max = document.documentElement.scrollHeight - viewport;
  for (const el of document.querySelectorAll<HTMLElement>('[data-reveal]')) {
    if (el.hasAttribute(GUARD_ATTR)) {
      // Re-check from the authored range after a resize.
      el.style.removeProperty('--reveal-range');
      el.removeAttribute(GUARD_ATTR);
    }
    const endScroll = rangeEndScroll(el, viewport);
    if (endScroll !== null && endScroll > max + 1) {
      el.style.setProperty('--reveal-range', SAFE_RANGE);
      el.setAttribute(GUARD_ATTR, '');
    }
  }
}

export function initRevealGuard(): void {
  if (started || typeof window === 'undefined') return;
  const tier = document.documentElement.dataset.tier;
  if (tier !== 'full' && tier !== 'lite') return;
  if (typeof CSS === 'undefined' || !CSS.supports('animation-timeline: view()')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  started = true;

  let timer = 0;
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => requestAnimationFrame(check), 150);
  };

  check();
  window.addEventListener('load', schedule, { once: true });
  window.addEventListener('resize', schedule, { passive: true });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(schedule).observe(document.body);
}
