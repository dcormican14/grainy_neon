/**
 * core/scroll: the only place that sets up smooth scrolling, ScrollTrigger and
 * the scroll spy. See ./README.md for the public API.
 *
 * Rules (architecture doc, "Scroll system and Safari compatibility"):
 * - The document ALWAYS scrolls natively. Lenis runs on `window` only (no
 *   wrapper, `syncTouch: false`) and only on `data-tier="full"` with a fine
 *   pointer and no reduced-motion preference. No normalizeScroll, no
 *   ScrollSmoother, no transformed wrapper, never `overflow: hidden` on
 *   html/body.
 * - GSAP + ScrollTrigger load with a dynamic import() on the full tier only, so
 *   lite and static visitors never download them.
 *
 * Events (all CustomEvents on `document`):
 *   dispatches  site:scroll          { progress: 0..1, velocity: px/s (signed) }
 *               site:section-change  { id: string, colorway: number }
 *   listens     site:scroll-to       { target: '#selector' | 'top' }
 *               site:scroll-lock     { locked: boolean }
 */
import type Lenis from 'lenis';
import { getTier } from '../capabilities';

export interface ScrollDetail {
  progress: number;
  velocity: number;
}

export interface SectionChangeDetail {
  id: string;
  colorway: number;
}

export interface ScrollToDetail {
  target: string;
}

export interface ScrollLockDetail {
  locked: boolean;
}

declare global {
  interface DocumentEventMap {
    'site:scroll': CustomEvent<ScrollDetail>;
    'site:section-change': CustomEvent<SectionChangeDetail>;
    'site:scroll-to': CustomEvent<ScrollToDetail>;
    'site:scroll-lock': CustomEvent<ScrollLockDetail>;
  }
}

/** Exponential decay time constant (ms) for velocity once scrolling stops. */
const VELOCITY_DECAY_MS = 140;
/** Below this |velocity| (px/s) the tail ends and a final 0 is published. */
const VELOCITY_EPSILON = 2;
/** Hard stop for the decay tail after the last movement (ms). */
const TAIL_MAX_MS = 900;
/** Distance (px) from the very top / bottom that counts as "at the edge" for the spy. */
const EDGE_PX = 2;

/**
 * Load GSAP + ScrollTrigger on the full tier (architecture doc: they drive the
 * shader uniforms and any future pinned sequence). They cost about 44 KB
 * gzipped. If the home-page JS budget (60 KB) needs the room, set this to
 * false: Lenis then runs its own rAF loop and velocity comes from the native
 * scroll diff; the events and their values stay the same.
 *
 * Set to false (coordinator decision, 2026-12-16): the site has no pinned
 * sequences, and with GSAP loaded the full-tier home page measured ~65.5 KB
 * gzipped against the 60 KB budget; without it, ~21 KB with identical events.
 * Flip back to true when a pinned/scrubbed GSAP timeline is actually needed.
 */
const LOAD_SCROLLTRIGGER = false;

/** Lenis on `window` only: no wrapper, no syncTouch (touch keeps native momentum). */
const LENIS_OPTIONS = {
  syncTouch: false,
  // Nested scrollers (dialogs, code blocks) keep native wheel scrolling.
  allowNestedScroll: true,
} as const;

const SECTION_SELECTOR = '[data-section]';
const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6';

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

let initialized = false;
let lenis: Lenis | null = null;
let lockedByEvent = false;
/** Velocity source from ScrollTrigger's page-level trigger, once loaded (full tier). */
let triggerVelocity: (() => number) | null = null;

let maxScroll = 0;
let rafId = 0;
let lastY = 0;
let lastT = 0;
let lastMoveT = 0;
let velocity = 0;
let lastPublishedProgress = -1;
let lastPublishedVelocity = Number.NaN;

let sections: HTMLElement[] = [];
let sectionObserver: IntersectionObserver | null = null;
/** Sections currently crossing the viewport's vertical centre line. */
const centreSections = new Set<HTMLElement>();
let activeSection: HTMLElement | null = null;

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------------------
// Public helpers
// ---------------------------------------------------------------------------

/** Page progress 0..1 (0 when the page doesn't scroll). */
export function getScrollProgress(): number {
  if (typeof window === 'undefined') return 0;
  const max = maxScroll || measureMax();
  if (max <= 0) return 0;
  return clamp01(window.scrollY / max);
}

/** The section the scroll spy currently reports, or null before the first report. */
export function getActiveSection(): SectionChangeDetail | null {
  return activeSection ? describeSection(activeSection) : null;
}

/** True when Lenis smoothing is running (full tier, fine pointer, no reduced motion). */
export function isSmoothScrollActive(): boolean {
  return lenis !== null;
}

/**
 * Scrolls to `'top'` or to the element matching a CSS selector, then moves
 * focus to it (a section's heading, else the element) and updates the hash.
 * Returns a Promise that resolves on arrival (or immediately when the target
 * doesn't exist).
 */
export function scrollToTarget(target: string): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const isTop = target === 'top' || target === '#' || target === '';
  let el: HTMLElement | null = null;
  if (!isTop) {
    try {
      el = document.querySelector<HTMLElement>(target);
    } catch {
      el = null; // invalid selector
    }
    if (!el) return Promise.resolve();
  }

  const focusEl = isTop
    ? document.querySelector<HTMLElement>(SECTION_SELECTOR) ?? document.getElementById('main')
    : el;

  return new Promise<void>((resolve) => {
    let done = false;
    const arrive = () => {
      if (done) return;
      done = true;
      if (focusEl) focusTarget(focusEl);
      updateHash(isTop ? null : el);
      resolve();
    };

    if (lenis) {
      lenis.scrollTo(isTop ? 0 : (el as HTMLElement), { onComplete: arrive });
      // Lenis skips onComplete when stopped or interrupted; never leave focus hanging.
      window.setTimeout(arrive, 2500);
      return;
    }

    const behavior: ScrollBehavior = reducedMotion() ? 'auto' : 'smooth';
    if (isTop) window.scrollTo({ top: 0, behavior });
    else (el as HTMLElement).scrollIntoView({ behavior, block: 'start' });
    waitForScrollToSettle().then(arrive);
  });
}

/**
 * Re-scans the document for `[data-section]` elements. initScroll() calls it;
 * call it again only if sections are added after load (the static site has
 * them all at load).
 */
export function refreshSections(): void {
  if (typeof document === 'undefined' || typeof IntersectionObserver === 'undefined') return;
  sectionObserver?.disconnect();
  centreSections.clear();
  sections = Array.from(document.querySelectorAll<HTMLElement>(SECTION_SELECTOR));
  if (sections.length === 0) return;

  sectionObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const target = entry.target as HTMLElement;
        if (entry.isIntersecting) centreSections.add(target);
        else centreSections.delete(target);
      }
      updateActiveSection();
    },
    // A zero-height line across the vertical centre of the viewport.
    { rootMargin: '-50% 0px -50% 0px', threshold: 0 },
  );
  for (const section of sections) sectionObserver.observe(section);
}

/**
 * Starts the scroll service. Idempotent: safe to call from several places
 * (the layout and a dev page may both include <ScrollService />).
 */
export function initScroll(): void {
  if (initialized || typeof window === 'undefined') return;
  const root = document.documentElement;
  if (root.dataset.scroll) return; // another copy of this module already started
  initialized = true;
  root.dataset.scroll = 'native';

  measureMax();
  lastY = window.scrollY;

  // Native scroll feeds the bus on every tier (Lenis also moves the native
  // scroll position, so this one listener covers all cases).
  window.addEventListener('scroll', requestFrame, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(onResize).observe(document.body);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      onResize();
      requestFrame();
    }
  });

  document.addEventListener('site:scroll-to', (event) => {
    const target = event.detail?.target;
    if (typeof target === 'string') void scrollToTarget(target);
  });
  document.addEventListener('site:scroll-lock', (event) => {
    lockedByEvent = Boolean(event.detail?.locked);
    if (!lenis) return;
    if (lockedByEvent) lenis.stop();
    else lenis.start();
  });

  refreshSections();
  // One initial event so subscribers get a starting value.
  publish(getScrollProgress(), 0, true);

  if (getTier() === 'full') scheduleIdle(() => void enhanceFullTier());
}

// ---------------------------------------------------------------------------
// Full tier: GSAP + ScrollTrigger (+ Lenis on fine pointers)
// ---------------------------------------------------------------------------

async function enhanceFullTier(): Promise<void> {
  const wantsLenis = matchMedia('(pointer: fine)').matches && !reducedMotion();
  const lenisModule = wantsLenis ? import('lenis').then((m) => m.default) : Promise.resolve(null);

  if (!LOAD_SCROLLTRIGGER) {
    // GSAP-free variant: Lenis runs its own rAF loop; velocity comes from the
    // native-scroll diff in frame().
    const LenisCtor = await lenisModule;
    if (!LenisCtor || reducedMotion()) return;
    startLenis(new LenisCtor({ ...LENIS_OPTIONS, autoRaf: true }));
    return;
  }

  // `gsap` (core + CSSPlugin): ScrollTrigger needs CSSPlugin, so the smaller
  // `gsap/gsap-core` entry is not enough.
  const [{ gsap }, { ScrollTrigger }, LenisCtor] = await Promise.all([
    import('gsap'),
    import('gsap/ScrollTrigger'),
    lenisModule,
  ]);

  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  // Page-level trigger: its velocity drives `site:scroll` from here on.
  const page = ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: requestFrame,
  });
  triggerVelocity = () => page.getVelocity();

  // Reduced motion may have been switched on while the chunks loaded.
  if (!LenisCtor || reducedMotion()) return;

  // Official Lenis + ScrollTrigger recipe: Lenis is driven by gsap.ticker.
  const instance = new LenisCtor({ ...LENIS_OPTIONS, autoRaf: false });
  instance.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => instance.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  startLenis(instance);
}

function startLenis(instance: Lenis): void {
  lenis = instance;
  document.documentElement.dataset.scroll = 'lenis';
  if (lockedByEvent) instance.stop();

  // Smooth in-page anchors while Lenis runs (without JS they jump natively).
  document.addEventListener('click', onAnchorClick);
}

function onAnchorClick(event: MouseEvent): void {
  if (!lenis || event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element | null)?.closest?.('a[href^="#"]');
  if (!(link instanceof HTMLAnchorElement)) return;
  if (link.target && link.target !== '_self') return;
  const hash = link.getAttribute('href') ?? '#';
  const target = hash === '#' || (hash === '#top' && !document.getElementById('top')) ? 'top' : hashToSelector(hash);
  if (target !== 'top' && !safeQuery(target)) return; // let the browser handle unknown targets
  event.preventDefault();
  void scrollToTarget(target);
}

// ---------------------------------------------------------------------------
// Progress / velocity bus
// ---------------------------------------------------------------------------

function requestFrame(): void {
  if (!rafId && !document.hidden) rafId = requestAnimationFrame(frame);
}

function frame(now: number): void {
  rafId = 0;
  const y = window.scrollY;
  const dt = lastT ? Math.max(1, now - lastT) : 1000 / 60;
  lastT = now;

  const moved = y !== lastY;
  if (moved) {
    const raw = triggerVelocity ? triggerVelocity() : ((y - lastY) / dt) * 1000;
    // Light smoothing: frame-to-frame deltas are noisy with wheel input.
    velocity += (raw - velocity) * 0.6;
    lastMoveT = now;
  } else {
    velocity *= Math.exp(-dt / VELOCITY_DECAY_MS);
  }
  lastY = y;

  const settled = !moved && (Math.abs(velocity) < VELOCITY_EPSILON || now - lastMoveT > TAIL_MAX_MS);
  if (settled) velocity = 0;

  publish(getScrollProgress(), velocity, false);
  updateActiveSection();

  if (settled) lastT = 0;
  else requestFrame();
}

function publish(progress: number, v: number, force: boolean): void {
  const rounded = Math.round(v * 10) / 10;
  if (!force && progress === lastPublishedProgress && rounded === lastPublishedVelocity) return;
  lastPublishedProgress = progress;
  lastPublishedVelocity = rounded;
  document.dispatchEvent(
    new CustomEvent<ScrollDetail>('site:scroll', { detail: { progress, velocity: rounded } }),
  );
}

function measureMax(): number {
  const doc = document.documentElement;
  maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
  return maxScroll;
}

let resizeQueued = false;
function onResize(): void {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    measureMax();
    requestFrame();
  });
}

// ---------------------------------------------------------------------------
// Scroll spy
// ---------------------------------------------------------------------------

function updateActiveSection(): void {
  if (sections.length === 0) return;
  const y = window.scrollY;
  let next: HTMLElement | null = null;

  if (maxScroll > 0 && y >= maxScroll - EDGE_PX) {
    next = sections[sections.length - 1]; // bottom: last section, even if it's short
  } else if (y <= EDGE_PX) {
    next = sections[0]; // top: first section
  } else if (centreSections.size > 0) {
    // Normally exactly one; if sections nest or overlap, the last in document order wins.
    for (const section of sections) if (centreSections.has(section)) next = section;
  } else {
    next = activeSection ?? sections[0]; // in a gap between sections: keep the current one
  }

  if (!next || next === activeSection) return;
  activeSection = next;
  const detail = describeSection(next);
  document.documentElement.dataset.activeSection = detail.id;
  document.dispatchEvent(new CustomEvent<SectionChangeDetail>('site:section-change', { detail }));
}

function describeSection(el: HTMLElement): SectionChangeDetail {
  const raw = Number.parseInt(el.dataset.colorway ?? '', 10);
  const colorway = Number.isFinite(raw) ? Math.min(3, Math.max(0, raw)) : 0;
  return { id: el.dataset.section || el.id, colorway };
}

// ---------------------------------------------------------------------------
// Focus, hash and arrival helpers
// ---------------------------------------------------------------------------

function focusTarget(el: HTMLElement): void {
  let target: HTMLElement = el;
  const focusable = el.hasAttribute('tabindex') || el.matches('a[href], button, input, select, textarea, summary');
  if (!focusable && el.matches(SECTION_SELECTOR)) {
    const labelledBy = el.getAttribute('aria-labelledby');
    const heading =
      (labelledBy ? document.getElementById(labelledBy.split(/\s+/)[0]) : null) ??
      el.querySelector<HTMLElement>(HEADING_SELECTOR);
    if (heading) target = heading;
  }
  if (!target.hasAttribute('tabindex') && !target.matches('a[href], button, input, select, textarea, summary')) {
    target.setAttribute('tabindex', '-1');
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
  }
  target.focus({ preventScroll: true });
}

function updateHash(el: HTMLElement | null): void {
  try {
    const url = el?.id ? `#${el.id}` : `${location.pathname}${location.search}`;
    history.replaceState(history.state, '', url);
  } catch {
    /* sandboxed or file: URLs */
  }
}

/** Resolves once the scroll position has stopped changing for a few frames. */
function waitForScrollToSettle(): Promise<void> {
  return new Promise((resolve) => {
    let last = window.scrollY;
    let still = 0;
    let frames = 0;
    let moved = false;
    const started = performance.now();
    const tick = () => {
      const y = window.scrollY;
      if (y !== last) {
        moved = true;
        still = 0;
        last = y;
      } else {
        still += 1;
      }
      frames += 1;
      // Wait a little longer if the scroll hasn't started yet (smooth scroll may lag a frame).
      const needed = moved ? 4 : 10;
      if (still >= needed || performance.now() - started > 3000 || (document.hidden && frames > 0)) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function hashToSelector(hash: string): string {
  const id = decodeURIComponent(hash.slice(1));
  return `#${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : id}`;
}

function safeQuery(selector: string): Element | null {
  try {
    return document.querySelector(selector);
  } catch {
    return null;
  }
}

function scheduleIdle(fn: () => void): void {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 1200 });
  else window.setTimeout(fn, 200);
}
