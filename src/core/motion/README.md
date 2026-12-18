# core/motion

The site's motion language: signal resolving out of noise, never spring. This folder provides the grain dissolve, the glitch reveal and the glitch accent.

## Files

| File | Role |
| --- | --- |
| `motion.css` | Everything visual (`@layer core`, keyframes `gn-*`). |
| `glitch.ts` | `glitch(el, opts?)` helper. It only toggles `[data-glitching]` and enforces the safety rules. |
| `glitch-reveal.ts` | Shows `[data-reveal="glitch"]` headings through one glitch burst as they come into view (full tier). |
| `reveal-guard.ts` | A tiny guard that keeps reveals near the end of a page from getting stuck part-revealed (see below). |
| `Motion.astro` | Imports `motion.css` globally and starts the glitch reveal and the guard. It renders no markup. DocumentLayout includes it. |

## Motion API (build contract)

- **`data-reveal`** on any element gives a grain dissolve as it scrolls into view. This is a CSS scroll-driven animation inside `@supports (animation-timeline: view())`, and it only runs when `html[data-tier="full"]` or `html[data-tier="lite"]`. Content is fully visible otherwise.
- **`data-reveal="glitch"`** hides a section heading until it is in view, then shows it through one glitch burst. It runs on the full tier only; lite falls back to the plain dissolve.
- **`import { glitch } from '../../core/motion/glitch'`**, then `glitch(el: HTMLElement, opts?: { duration?: number }): Promise<void>`, runs one 150–250 ms glitch burst: two clip-path slices, a 1–2 px rust/teal channel split, `steps()` timing, then a clean settle. It does nothing on the `static` or `lite` tier, or under reduced motion. It needs `data-text` on the element and fills that from `textContent` when missing.
- Tokens: `--ease-signal`, `--dur-dissolve`, `--dur-glitch`, `--dissolve-distance` (in `tokens.css`).

### Usage

```astro
<p class="about-block__body" data-reveal>…</p>
<h2 id="about-title" class="about-block__title" data-reveal="glitch">About</h2>
```

```ts
import { glitch } from '../../core/motion/glitch';

const name = document.querySelector<HTMLElement>('[data-module="hero"] [data-hero-name]');
if (name) await glitch(name);              // 200 ms (the --dur-glitch token)
link.addEventListener('pointerenter', () => glitch(label, { duration: 160 }));
```

## Grain dissolve: how it works

The element resolves through rising densities: sparse grain, then dense grain, then denser grain, then solid. Opacity rises from 0, and the element drifts up by `--dissolve-distance` with `--ease-signal`.

- Six mask layers: three fixed-size tiles of thresholded `feTurbulence` noise (so grain size never depends on element size), and three "gates". A gate is a gradient 1000% of the element's height whose `mask-position` slides from its transparent end to its opaque end, so the element sees a near-uniform alpha rising from 0 to 1. The layers are composited with `add`/`intersect`: `((((denser ∩ gate2) ∪ dense) ∩ gate1) ∪ sparse) ∪ solidGate`. Each gate opens over a short span and then holds, so the density steps up like a dither instead of fading.
- Only `opacity`, `translate` and `mask-position` animate. The `mask-image` exists only inside the keyframes (0% to 98%), so a finished or never-run reveal has **no mask at all**. Focus rings, descenders and shadows are never clipped.
- Range: `animation-range: var(--reveal-range, entry 0% entry 100%)`. It finishes when the element has fully entered, which is always reachable, even for the last element on a page. The Firefox note applies: the shorthand uses a `1ms` duration, and `animation-timeline: view()` comes after it.
- Use it on blocks (paragraph groups, figures, list items), not on tiny inline spans: a 20 px label dissolves over 20 px of scroll.

## Glitch reveal

Section headings and case-study titles use `data-reveal="glitch"`. On the full tier each one stays hidden until three quarters of it is on screen, then appears through one 240 ms `glitch()` burst: the same accent the hero name gets on load. It runs once per heading per page load.

- `glitch-reveal.ts` (started by `Motion.astro`) watches the headings with an `IntersectionObserver` (threshold 0.75). It waits for `site:ready`, so nothing glitches behind the loader, with a 4 s fallback in case that event never arrives.
- The hiding CSS (`opacity: 0` until `[data-revealed]`) is keyed on `html[data-glitch-reveal]`, which the script sets only once it is watching. Without JS, or if the script fails, the headings are simply visible.
- The 2-bursts-per-second limit still applies. A heading whose burst is refused (say, during a fast scroll past several sections) still appears, just without the glitch.
- Lite gets the plain grain dissolve. Static, reduced motion and print get no reveal.
- **Layout note:** `[data-reveal="glitch"]` gets `inline-size: fit-content; max-inline-size: 100%` on **every tier** (so layout never differs between tiers), which keeps the glitch slices on the text instead of an empty full-width box. A module can override the width from its own layer.
- The heading must meet the glitch requirements below (plain text, free `::before`/`::after`).

## Reveal guard

A scroll-driven reveal only completes if the page can scroll far enough to reach the end of its range. After load, and on resize or height changes, `reveal-guard.ts` computes each `[data-reveal]`'s range end. If the page can't scroll that far (a custom `--reveal-range` on an element close to the end of a page), it sets `--reveal-range: entry 0% entry 100%` inline (marked `data-reveal-guarded`). It runs only on full/lite with scroll-timeline support and no reduced motion.

## Glitch

- CSS state: `[data-glitching]` (full tier, no reduced motion). For the burst, the real text is painted with `-webkit-text-fill-color: transparent`, but it stays in the DOM and remains the accessible text. `::before` redraws it without two slices and adds the channel split (`--glitch-split: clamp(1px, 0.012em, 2px)` in rust and teal). `::after` draws only the two slices, shifted sideways. Both copies use `content: attr(data-text) / ""` (empty alt text, so they're never announced), inherit the element's typography and padding, and end on a frame identical to the real text.
- Timing: 4 displaced states plus a clean settle, `steps(1, jump-end)`, over `--glitch-duration` (set inline by the helper; default `--dur-glitch`, clamped to 150–250 ms).
- Safety (WCAG 2.3.1): **at most 2 bursts in any 1 s window, page-wide**. Calls over the limit, or on an element that is already glitching, resolve immediately and do nothing. It never loops.
- Requirements for the element: plain text, with `::before`/`::after` otherwise unused (a module's own pseudo-element rules would win over core). It gets `position: relative` during the burst unless the module positions it. If it's inline, keep it to one line, or make it `inline-block`/block.
- `data-text` set by the helper is refreshed from `textContent` on every call (tracked with `data-glitch-auto-text`). An author-provided `data-text` is left alone.
- `canGlitch()` is also exported: true when a burst would actually run.

## CSS hooks

| Hook | Default | Effect |
| --- | --- | --- |
| `--reveal-range` | `entry 0% entry 100%` (dissolve) | Per-element scroll range |
| `--glitch-duration` | `var(--dur-glitch)` | Set inline by `glitch()` |
| `--glitch-split` | `clamp(1px, 0.012em, 2px)` | Channel-split offset |

## Off switches

- No JS (no `data-tier`), the `static` tier, no `animation-timeline` support, or `prefers-reduced-motion: reduce`: no reveal, no mask and no offset, so content shows immediately. A separate `@media (prefers-reduced-motion: reduce)` block also forces `animation: none` and disables the glitch pseudo-elements.
- Print: reveals and the glitch are scoped to `@media screen`, so printed pages (and the resume PDF) never capture a half-revealed state.

## Dev page

`/dev/motion` (noindex, never linked) has long grid content, sections with `data-section`/`data-colorway`, dissolve blocks, glitch-reveal headings, glitch buttons (single, and a 10-call volley that shows how many ran), and a live `site:scroll` / `site:section-change` readout. Force a tier with `?tier=static|lite|full`.
