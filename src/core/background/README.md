# core/background

The site's one atmosphere: a fixed, full-page **grainy neon contour gradient** behind everything. A CSS baseline ships to everyone (it works without JS). A WebGL2 fragment shader is layered on top on capable devices. Heat is pushed to the page edges so the reading column stays dark (the **quiet zone**).

| File | Role |
| --- | --- |
| `Background.astro` | Markup: the fixed `.background` wrapper, four CSS colorway layers, grain, the grid probe. Loads `background.ts`. |
| `background.css` | All styles, in `@layer core`. |
| `shader.frag.glsl` | The fragment shader (imported with `?raw`). |
| `background.ts` | Tier logic, WebGL2 setup, uniforms, events, resize, scroll-only motion and context loss. |

Usage: render `<Background />` once per page, as a direct child of `<body>` (DocumentLayout does this). Don't put it inside a transformed, filtered or `contain`ed ancestor, because `position: fixed` breaks there. If it's rendered twice, the script keeps the first instance and removes the rest.

## What it renders

```
div.background[data-core="background"][aria-hidden="true"]   fixed, 100% x 100lvh, z-index var(--z-background), opaque --ink
  div.background__fallback                                   CSS baseline (hidden once the canvas has faded in)
    div.background__layer--0..3                              one colorway each, cross-faded with opacity
      span.background__glow--right / --left                  radial gradients, grid-placed outside the reading column
    div.background__grain                                    tiled SVG feTurbulence (background-image), overlay at 0.2
  div.background__probe > span.background__probe-meta / -body  invisible copy of the page grid (quiet-zone probe)
  canvas.background__canvas[aria-hidden="true"]              added by background.ts (WebGL2 only)
```

`src/styles/base.css` sets `body { isolation: isolate }` (it used to live here). body has an opaque `--ink` background (the Safari rule), and without a stacking context on body that background would paint **over** the `z-index: -1` wrapper. The rule has no visual or layout side effects.

## Tiers

| Tier (`html[data-tier]`) | Background |
| --- | --- |
| no JS (attribute absent) | CSS layer, colorway 0, no animation. |
| `static` (reduced motion) | If WebGL2 exists: **one frozen WebGL frame** (colorway 0, redrawn only on resize). Otherwise the CSS layer, colorway 0. Ignores scroll and section events. State mode `frozen`. |
| `lite` | CSS only. `data-colorway` on the wrapper cross-fades the four layers (`opacity`, 1.2 s). Where `animation-timeline: scroll()` is supported, the glows drift ±5 % vertically with page scroll (transform only). No canvas. |
| `full` | WebGL2 shader, animated. Falls back to the CSS layer (with colorway cross-fades) if WebGL2, shader compilation or the palette read fails. |

WebGL starts **after first paint** (`requestAnimationFrame` → `requestIdleCallback` with a 1.2 s timeout), so it never blocks LCP. The shader source is a separate chunk that is dynamically imported at that point (about 3.5 KB gzip), so the lite tier never downloads it. The always-loaded script is about 3.4 KB gzip. When the renderer starts, it snaps to the current section and progress (no sweep from colorway 0 after a mid-page reload). The canvas fades in over the CSS layer (opacity, 900 ms; 200 ms in `static`). After the fade, the CSS layer gets `visibility: hidden` so it stops being composited. Nothing ever animates `filter` or `backdrop-filter`.

## Shader

fBm (4 octaves of value noise) → domain warping → two hot spots (warm and cool) at the right edge (just past it on phones, just inside it on desktop) combined as a **soft union** (sum plus a share of their overlap, so the gap between them is lifted) plus a fill over columns 10–12 on desktop, plus soft light leaks in the left rail strip → gently shaded by a warped terrain field → a **soft knee** instead of a hard clip, so the core keeps a gradient → **continuous** (no bands, no contour lines) smooth four-stop colour ramp mixed in **OKLab**: ink (with a faint plum haze) → `--plum-shadow` → `--rust` → `--ember` on the warm side, and → `--teal` → `--aqua` on the cool side. Where warm meets cool, the hue swings through plum's violet at the blend's own lightness, instead of passing through the grey midpoint of two complements or a dark seam. The result reads as one blob of light rather than separate layers. Monochrome **grain is added after colour**, tuned between "TV static" and "a film over a picture": it travels with the field (offset by the same scroll amount, snapped to whole pixels) and slowly **boils** as you scroll: `GRAIN_BOIL` (48) new patterns over the whole page, each cross-faded into the next with the variance kept constant. On the home page that is one new pattern about every 200 px scrolled: still at rest, a slow boil at reading speed, livelier on a fast flick. It lives mostly in the light (10 % strength over the dark field), so the reading column never looks like it sits behind a screen. Grain is weaker in the dark field and stronger in the glow.

### Colorways (`uSection`)

| Colorway | Sections | Look |
| --- | --- | --- |
| 0 | hero, About | Large rust/ember hot spot at the upper right; a teal glow low; warm light leaks on the left |
| 1 | Projects | Teal/aqua hot spot at mid right; a rust accent at the top; cool leaks on the left |
| 2 | Experience, Writing | Warm at the top right, cool at the bottom right, blending through violet |
| 3 | Contact | Rust over teal like colorway 2, slightly softer (gain 0.94), same size |

The parameters live in the `WARM`, `COOL` and `MISC` tables at the top of `shader.frag.glsl`. `uSection` is an eased float, and the tables are blended linearly, so a change from 0 to 3 slides the hot spots through the intermediate colorways in about 1.5 s.

### Uniforms

| Uniform | Type | Source |
| --- | --- | --- |
| `uRes` | vec2 | drawing-buffer size (px) |
| `uTime` | float | drift seconds; advances **only while scrolling**, frozen at rest and in `static` |
| `uScroll` | float 0–1 | `site:scroll.progress`, eased (τ 0.25 s); moves the noise domain and the grain **up** the screen as the page scrolls down (1.6 / 1.35 ≈ 1.19 viewport heights over the whole page, slower than the content, so it reads as scrolling past the light), and slightly shifts the hot spots. It no longer changes the warp strength, which made the glow spread wider towards the end of the page |
| `uVelocity` | float 0–1 | `|site:scroll.velocity| / 2600 px/s`, rises fast (τ 0.12 s) and settles slowly (τ 0.7 s) once events stop for 160 ms; adds a little warp (it no longer changes the grain) |
| `uSection` | float 0–3 | `site:section-change.colorway`, eased (τ 0.9 s, so a section change glides rather than snaps) |
| `uGrain` | float | base grain amplitude (0.11, `GRAIN` in background.ts) |
| `uQuiet` | vec2 | reading-column start and end in buffer px (from the probe) |
| `uInk`, `uPlum`, `uRust`, `uEmber`, `uTeal`, `uAqua` | vec3 | OKLab colours read from tokens at init (`getComputedStyle`) |

### Loop and budget

- DPR capped at 1.5, render scale 0.75, one canvas, one context (`alpha: false`, no AA or depth, `powerPreference: 'low-power'`). The vertex stage uses `gl_VertexID` (one triangle, no buffers).
- **Motion is scroll-only.** At rest the background is still (it is always "paused"); there is no ambient animation and so no pause control (WCAG 2.2.2 only applies to motion that starts on its own). While scrolling, or while any uniform is easing afterwards, every rAF is drawn; then the loop sleeps until the next event, with the last frame left on screen.
- The loop also stops on `visibilitychange` (hidden), and permanently in `static`.
- `ResizeObserver` on the wrapper. A **height-only change of 25 % or less is ignored** (toolbar collapse), so the buffer isn't reallocated. A width change re-reads the probe.
- `webglcontextlost`: the canvas fades out, the CSS layer shows again, and the state changes to `css`. `webglcontextrestored` rebuilds the program and fades back in.
- Shader compile or link errors fall back to CSS silently (`console.warn` only in dev).
- Compile and link are **non-blocking** where `KHR_parallel_shader_compile` exists (Chrome, Edge, Firefox): the program is polled with `COMPLETION_STATUS_KHR` every 16 ms before `LINK_STATUS` is read. A synchronous status query blocked the main thread for the whole compile on ANGLE/Direct3D (a ~700 ms long task under Lighthouse's 4× CPU throttling; TBT went from 640 ms to 210 ms).

## Events

All are `CustomEvent`s on `document`. The background imports no other service.

| Direction | Event | Detail | Notes |
| --- | --- | --- | --- |
| in | `site:scroll` | `{ progress, velocity }` | Ignored in `static`. |
| in | `site:section-change` | `{ colorway }` | Sets `data-colorway` on the wrapper (lite and full) and the `uSection` target. Ignored in `static`. |
| out | `site:background-ready` | `{ mode: 'webgl' \| 'css' }` | Once: after the first WebGL frame, or as soon as CSS is chosen. |
| out | `site:background-state` | `{ paused, mode: 'webgl' \| 'css' \| 'frozen' }` | Sent at start (`css`) and on every mode change. `paused` is always `true`: the background only moves while scrolling. |
| out | `html[data-background]` | `webgl` \| `css` | Set together with `ready`. The wrapper also gets `data-mode` with the same value. |

Defaults until the first event: colorway 0, progress 0, velocity 0.

## Quiet zone (contrast)

Secondary text (`--stone`) and links (`--rust-light`) need a background relative luminance of **≤ 0.0155** for 4.5:1. The ink is 0.0071.

- **Shader:** `background.ts` reads the rects of the probe's two children, which sit on the page grid tokens (`grid-column: var(--col-meta)` and `var(--col-body)`). It passes their union as `uQuiet`: on desktop columns 1–9 **plus one gutter** (so the glow starts at column 10), and the full width between the page margins on mobile. On desktop the right mask reaches full strength about 62 % of the way across columns 10–12 (with an outward-only noise wiggle), the hot spots sit just inside the right edge and are 12 % taller, and a low terrain-shaped fill lights the rest of the region, so the glow reads as an atmosphere that reaches both right corners rather than an edge strip. The right and left masks are built from the **unwarped** x coordinate and are exactly 0 inside that span. The noise wiggle only ever moves the boundary outwards. Margins narrower than about 7 % of the width (mobile) keep the edge glow at 0.85 gain, as a thin edge light.
- **CSS:** the glows are grid items placed from column 10 to the right edge (desktop), or confined to the page margins (mobile). On desktop the gradients are larger than the box (reaching the corners) and a static `mask-image` ramps the first 45 % of the box in from transparent, so there is no hard edge at column 10.
- **Measured** after the integration pass (Chrome 159 on a real GPU, `PUBLIC_BG_DEBUG=1` build, screenshots with all foreground hidden; colorways 0, 0.5, 1, 1.5, 2, 2.5, 3; 7 times × 3 progress values × velocity 0 and 1; script: `.tmp/integration/measure.mjs`). Maximum relative luminance in columns 1–9: desktop 1440×900 **0.0132** (colorway 3: 0.0123), mobile 390×844 **0.0137** (colorway 3: 0.0123). The maximum always came from grain at full velocity (grain no longer rises with velocity, so these figures are now an upper bound); the 99.9th percentile is 0.010–0.012. CSS layers (lite and no-JS, all colorways): **0.0086** on both viewports. Limit: 0.0155. `tests/contrast.spec.ts` re-checks every text run against the live background on every `npm test`.
- Outside the column the glow is meant to be bright. Desktop 1440 px (WebGL, colorways 0–2 / 3), maximum luminance by distance past the end of column 9: +30 px 0.013, +100 px ≈ 0.017, +130 px ≈ 0.020–0.034, +160 px ≈ 0.035–0.044, +200 px 0.065–0.112, +250 px 0.14–0.27, +300 px 0.23–0.61 (colorway 3: 0.032 at +200, 0.096 at +300). Between 51 % and 58 % of columns 10–12 is lit above 0.02 (colorway 3: 32 %), up from a strip about 150 px wide before. CSS layer: 0.019 at +100 px, 0.10 at +200 px, 0.19–0.23 at +300 px. Mobile keeps a thin edge light in the page margins (≈ 0.15–0.30). Cream display text (large-text 3:1 limit ≈ 0.23) can run a little past column 9. **Never place stone, rust-light or other small text in columns 10–12** (`tests/layout.spec.ts` enforces this).

## Tuning

- **Palette:** edit the tokens in `src/styles/tokens.css` (`--ink`, `--plum-shadow`, `--rust`, `--ember`, `--teal`, `--aqua`). The shader reads them at init, and any CSS colour syntax works. The CSS layers use the same tokens.
- **Colorway shapes:** the `WARM`, `COOL` and `MISC` tables in `shader.frag.glsl`, plus the matching `.background__layer--N` rules in `background.css`.
- **Keep the glow the same size everywhere.** The colorways are balanced so the glow lights about the same share of columns 10–12 in every section; if they differ, the blob visibly grows and shrinks as you move between sections. Measured on desktop 1440×900 with all foreground hidden, share of pixels with luminance > 0.05 in the right 380 px, along the real scroll path (colorway and progress together): **35–41 %** at two different drift times (it was 16 % at Contact to 42 % at Experience before balancing). Mean luminance: 0.066–0.096. Three things drive the size, so check all three after a change: the tables (radius × amplitude, and keep the warm spot above the cool one so a blend never has them cross), anything that varies with `uScroll` (the warp strength used to), and the noise that moves the glow's left edge (`wig`, kept to a fixed base plus a narrow, fine-grained ripple so its average doesn't wander as the field drifts).
- **Blending:** the `spots` soft union and `fill` (how much the hot spots merge), the soft knee `1.0 - exp(-2.2 * …)` (how bright the core gets before it saturates), the `terrain` smoothstep (how patchy the liquid shading is) and the violet `bridge` strength. In the CSS layers, each colorway has overlapping radial spots over a vertical wash through `--glow-violet`.
- **Grain:** `GRAIN` in `background.ts` (strength), `GRAIN_BOIL` in `shader.frag.glsl` (how fast it evolves while scrolling: higher is livelier, 0 is a rigid sheet), the `0.1 + 0.9 * …` weight (how much grain sits over the dark field), and `--background-grain-opacity` / `--background-grain-size` on `.background` (CSS).
- **Quiet zone:** it follows `--col-meta` / `--col-body` automatically. To make the edge glow start further out, raise the `wig` factor or shape `mR` in the shader. After any change, re-run the luminance check (bench page plus a screenshot sampler) and keep the reading-column maximum ≤ 0.0155.
- **Motion:** `t = uTime * 0.012` (ambient speed), `drift` (hot-spot breathing), and the easing time constants in `background.ts`.

## Test bench

`/dev/shader` (noindex) has long text on the real grid, sections for all four colorways, a scroll-service simulator (it turns itself off when the real service is present) and a panel for forcing colorways, a fake fast scroll and hiding the text. In dev, or in a build made with `PUBLIC_BG_DEBUG=1`, `window.__gnBackground` exposes `state()`, `setTime(t)`, `setUniforms({section, progress, velocity})`, `bench(n)` and `loseContext()` for screenshots and measurements. Normal production builds don't include this hook.

## Tokens used

`--ink`, `--plum-shadow`, `--rust`, `--ember`, `--teal`, `--aqua`, `--z-background`, `--grid-columns`, `--grid-gutter`, `--page-margin-start`, `--page-margin-end`, `--col-meta`, `--col-body`, `--ease-signal`.

## Dependencies

`../capabilities` (`getTier()`). No libraries.

## Not verified here

Real-device frame rates (mid-range Android, iPhone in Low Power Mode) and Safari bar tinting on a real iPhone. Both are in the launch checklist.
