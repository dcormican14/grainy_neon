# core/scroll

Smooth scrolling that keeps native scrolling, the scroll spy, and the progress and velocity bus. It's the only place that sets up Lenis and GSAP ScrollTrigger.

## Files

| File | Role |
| --- | --- |
| `scroll.ts` | The service. Exports `initScroll()` and the helpers below. |
| `ScrollService.astro` | A `<script>` that calls `initScroll()`. It renders no markup. DocumentLayout includes it. |

## Behaviour by tier

| | `full` + fine pointer, no reduced motion | `full` + coarse pointer | `lite` / `static` |
| --- | --- | --- | --- |
| Scrolling | Native document scroll; Lenis smooths the wheel on `window` | Native | Native |
| GSAP + ScrollTrigger | Loaded with a dynamic `import()` when the page is idle | Loaded the same way | Never downloaded |
| Lenis | `syncTouch: false`, `autoRaf: false`, driven by `gsap.ticker` | No | No |
| `site:scroll` velocity | ScrollTrigger `getVelocity()` on a page-level trigger | Same | Native scroll diff (px/s) |
| In-page `a[href^="#"]` clicks | Smooth (Lenis), then focus and hash | Native jump | Native jump |

Hard rules: no custom Lenis wrapper, no `syncTouch`, no `normalizeScroll`, no ScrollSmoother, no transformed wrapper, and never `overflow: hidden` on `html` or `body`. `ScrollTrigger.config({ ignoreMobileResize: true })` is always set.

## Events (CustomEvents on `document`)

| Direction | Event | `detail` | Notes |
| --- | --- | --- | --- |
| dispatches | `site:scroll` | `{ progress: number, velocity: number }` | `progress` is 0 to 1 for the whole page. `velocity` is in px/s, signed (positive means scrolling down), rounded to 0.1. At most one event per animation frame. One event fires on init. After movement stops, velocity decays over about 140 ms and a final event with `velocity: 0` is sent. Nothing runs while the tab is hidden. |
| dispatches | `site:section-change` | `{ id: string, colorway: number }` | Scroll spy: the `[data-section]` crossing the viewport's vertical centre. At the very top it reports the first section, and at the very bottom the last one (even when it's short). It fires once on init and then on every change. `colorway` comes from `data-colorway`, clamped to 0 to 3. |
| listens | `site:scroll-to` | `{ target: string }` | `'top'` or a CSS selector. Lenis `scrollTo` when Lenis is active; otherwise `scrollIntoView` / `scrollTo` with `behavior: 'smooth'` (`'auto'` under reduced motion). On arrival it moves focus (see below) and updates the hash with `history.replaceState` (`'top'` clears it). |
| listens | `site:scroll-lock` | `{ locked: boolean }` | `lenis.stop()` / `lenis.start()`. A no-op without Lenis. Never touches `overflow`. Pair it with `<dialog>.showModal()`. |

**Focus on arrival:** if the target is already focusable (it has `tabindex`, or it's a link or form control), it gets focus. A `[data-section]` passes focus to its `aria-labelledby` heading (otherwise its first `h1` to `h6`). Anything else gets focus itself. A temporary `tabindex="-1"` is added when needed and removed on blur. Focus always uses `preventScroll: true`.

## Exports

```ts
import {
  initScroll,          // () => void. Idempotent; ScrollService calls it.
  scrollToTarget,      // (target: 'top' | selector) => Promise<void>. Same as dispatching site:scroll-to.
  getScrollProgress,   // () => number, 0 to 1
  getActiveSection,    // () => { id, colorway } | null. For listeners that start after the initial event.
  isSmoothScrollActive,// () => boolean (Lenis running)
  refreshSections,     // () => void. Re-scan [data-section] if sections are added after load.
} from '../../core/scroll/scroll';
```

The `site:*` event detail types are declared globally (`DocumentEventMap`), so `document.addEventListener('site:scroll', (e) => e.detail.progress)` is typed.

## Root attributes it sets

| Attribute | Values | Use |
| --- | --- | --- |
| `html[data-scroll]` | `native` (from start), `lenis` (once Lenis runs) | Debugging, tests, optional CSS hooks. It also guards against a second init. |
| `html[data-active-section]` | the active section id | Lets late subscribers or CSS read the current section. |

Lenis also adds its own classes to `html` (`lenis`, `lenis-smooth`, `lenis-stopped`, `lenis-scrolling`). Its stylesheet isn't imported, so `lenis-stopped` never sets `overflow`. Add `data-lenis-prevent` to a nested scroller that should never be smoothed. Nested scrollers already scroll natively, because `allowNestedScroll: true` is set.

## Section contract (read, not owned)

```html
<section id="about" data-section="about" data-colorway="0" aria-labelledby="about-title">
```

## Budget switch

`LOAD_SCROLLTRIGGER` (top of `scroll.ts`; **currently `false`**, set by the coordinator to meet the 60 KB home-page budget). These are the gzipped sizes when the GSAP chunks load on the full tier:

| Chunk | gzip |
| --- | --- |
| ScrollService entry (this code) | 3.3 KB |
| `gsap` (core + CSSPlugin; ScrollTrigger needs CSSPlugin, so `gsap/gsap-core` alone throws) | 27.1 KB |
| `gsap/ScrollTrigger` | 17.4 KB |
| `lenis` | 6.2 KB |

Setting it to `false` drops GSAP and ScrollTrigger (about 44.5 KB). Lenis then runs its own rAF loop (`autoRaf: true`), and velocity comes from the native scroll diff. Events and values stay the same; both variants pass the same Playwright checks.

## Safari and iOS notes

- On a phone (coarse pointer) Lenis is never created, so iOS keeps its own momentum and toolbar collapse.
- iOS behaviour isn't verifiable on Windows/Chrome. Re-check the launch-checklist iPhone items on a device.
