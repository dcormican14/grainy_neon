/**
 * glitch(el, opts?): one 150-250 ms "tech glitch" burst (architecture doc,
 * "Motion language: signal, not spring"): two offset clip-path slices plus a
 * 1-2 px rust/teal channel split, stepped timing, then a clean settle.
 *
 * The visual states live in motion.css under `[data-glitching]`; this helper
 * only toggles that attribute and enforces the safety rules:
 * - no-op (resolves immediately) unless `data-tier="full"` and reduced motion
 *   is off;
 * - at most MAX_BURSTS_PER_SECOND bursts page-wide in any 1 s window, so the
 *   page stays far under WCAG 2.3.1's three flashes per second;
 * - calls on an element that is already glitching are ignored;
 * - it never loops.
 *
 * The element should hold plain text and leave ::before/::after free: the
 * slices are pseudo-element copies of `data-text`, which is filled from
 * textContent when missing.
 */

export interface GlitchOptions {
  /** Burst length in ms, clamped to 150-250. Default: the --dur-glitch token (200 ms). */
  duration?: number;
}

const MIN_DURATION = 150;
const MAX_DURATION = 250;
const DEFAULT_DURATION = 200;
const MAX_BURSTS_PER_SECOND = 2;
const WINDOW_MS = 1000;

/** Start times of recent bursts, page-wide. */
const recentBursts: number[] = [];

function motionAllowed(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.documentElement.dataset.tier !== 'full') return false;
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function tokenDuration(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--dur-glitch').trim();
  const ms = raw.endsWith('ms') ? parseFloat(raw) : raw.endsWith('s') ? parseFloat(raw) * 1000 : NaN;
  return Number.isFinite(ms) ? ms : DEFAULT_DURATION;
}

/** Reserves a slot in the page-wide rate limit; false when the budget is spent. */
function takeBurstSlot(now: number): boolean {
  while (recentBursts.length > 0 && now - recentBursts[0] >= WINDOW_MS) recentBursts.shift();
  if (recentBursts.length >= MAX_BURSTS_PER_SECOND) return false;
  recentBursts.push(now);
  return true;
}

export function glitch(el: HTMLElement, opts: GlitchOptions = {}): Promise<void> {
  if (!el || !el.isConnected || !motionAllowed()) return Promise.resolve();
  if (el.hasAttribute('data-glitching')) return Promise.resolve();
  if (!takeBurstSlot(performance.now())) return Promise.resolve();

  // data-text is the copy drawn into the slices. Keep it in sync with the
  // text when we were the ones who set it (e.g. a loader readout that changes).
  if (!el.hasAttribute('data-text') || el.hasAttribute('data-glitch-auto-text')) {
    el.dataset.text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    el.setAttribute('data-glitch-auto-text', '');
  }

  const requested = opts.duration ?? tokenDuration();
  const duration = Math.min(MAX_DURATION, Math.max(MIN_DURATION, requested));

  return new Promise<void>((resolve) => {
    el.style.setProperty('--glitch-duration', `${Math.round(duration)}ms`);
    el.setAttribute('data-glitching', '');
    window.setTimeout(() => {
      el.removeAttribute('data-glitching');
      el.style.removeProperty('--glitch-duration');
      if (el.getAttribute('style') === '') el.removeAttribute('style');
      resolve();
    }, duration);
  });
}

/** True while a glitch burst would actually run (full tier, no reduced motion). */
export function canGlitch(): boolean {
  return motionAllowed();
}
