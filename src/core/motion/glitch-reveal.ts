/**
 * Glitch reveal: [data-reveal="glitch"] (full tier only).
 *
 * Each such element (section headings, case-study titles) stays hidden until
 * it is mostly in view, then appears through one glitch() burst: the same
 * accent the hero name gets on load. It runs once per element per page load.
 *
 * Safety:
 * - The hiding CSS is keyed on html[data-glitch-reveal], which this script
 *   sets only once it is actually watching the elements, so without JS, or
 *   if anything here fails, the headings are simply visible.
 * - Only on the full tier with motion allowed. Lite gets the grain dissolve
 *   (the plain [data-reveal] rule), static and reduced motion get nothing.
 * - glitch() keeps its page-wide limit of 2 bursts per second. When a burst
 *   is refused, the element still appears, just without the glitch.
 * - Waits for site:ready (the loader has exited) so the first burst is seen,
 *   with a timeout in case that event never arrives.
 */
import { canGlitch, glitch } from './glitch';

const SELECTOR = '[data-reveal="glitch"]';
const ROOT_ATTR = 'data-glitch-reveal';
const DONE_ATTR = 'data-revealed';
const READY_TIMEOUT_MS = 4000;
const BURST_MS = 240;

let started = false;

function reveal(el: HTMLElement): void {
  el.setAttribute(DONE_ATTR, '');
  void glitch(el, { duration: BURST_MS });
}

export function initGlitchReveal(): void {
  if (started || typeof window === 'undefined') return;
  if (!canGlitch() || typeof IntersectionObserver === 'undefined') return;
  const els = [...document.querySelectorAll<HTMLElement>(SELECTOR)];
  if (els.length === 0) return;
  started = true;

  const root = document.documentElement;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        reveal(entry.target as HTMLElement);
      }
    },
    // Most of the heading is on screen, so the burst is actually seen.
    { threshold: 0.75 },
  );

  // Hide only from here on, once the observer is ready to bring them back.
  root.setAttribute(ROOT_ATTR, '');

  let begun = false;
  const begin = (): void => {
    if (begun) return;
    begun = true;
    for (const el of els) observer.observe(el);
  };

  if (root.hasAttribute('data-ready')) {
    begin();
  } else {
    document.addEventListener('site:ready', begin, { once: true });
    window.setTimeout(begin, READY_TIMEOUT_MS);
  }
}
