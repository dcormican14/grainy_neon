# Loader

The first-visit loading screen. It's a full-screen, opaque `--ink` overlay showing the owner's name in display type and a mono readout (`initializing · shader · fonts · assets`), and it leaves with a grain dissolve. It's decorative (`aria-hidden="true"`): the real page is server-rendered beneath it.

```astro
<Loader name={profile.name} />   {/* must be the FIRST element in <body> */}
```

## Props

| Prop | Type | Notes |
| --- | --- | --- |
| `name` | `string` | Shown in `--fs-hero` / weight 900. DocumentLayout passes `profile.name`. |

**Layout:** the name and readout are anchored from the top (not vertically centred), so the font swap and the ticking readout can only grow the block downward and never shift it (Lighthouse CLS went from 0.074 to 0.005).

## Sequence

1. **Server HTML:** the loader is the first element in `<body>`. CSS hides it without JS (`html:not(.js)`) and on repeat visits (`html.loaded`, set by the head script from sessionStorage `gn:loaded`).
2. **Waits for:**
   - `document.fonts.load('900 1em Figtree')` and `document.fonts.ready` (a failure still counts as settled);
   - the background: `html[data-background]` already set, or `site:background-ready`;
   - `img[data-loader-wait]`, via `.decode()` (none on the page means done).
   
   Each signal ticks in the readout (`shader ok`) with a short `glitch()` on its label.
3. **Timing,** measured from navigation start with `performance.now()`:
   - **Minimum:** 600 ms.
   - **Hard cap:** the loader is completely gone by 2500 ms. The exit starts no later than 2500 ms minus the exit duration, and a timer at 2500 ms finishes it regardless.
   - **Fail-safe:** if the script never runs, a CSS animation hides the loader at 4 s.
4. **Exit:**
   - **Full and lite tiers:** a grain dissolve over `--dur-dissolve` with `--ease-signal`. Three mask layers (a solid ramp, plus a grain tile intersected with a wider ramp) slide upward by `mask-position`, while the name drifts `--dissolve-distance` and glitches once. Only mask position, opacity and transform animate.
   - **Reduced motion or static tier:** a 200 ms opacity fade.
   - **Then:** `hidden` (`display: none`; iOS 27 keeps an overlay's tint if it only fades out) → `sessionStorage.setItem('gn:loaded', '1')` (in try/catch) → `data-ready` on `<html>` → `site:ready`.
5. **Repeat visit:** `data-ready` and `site:ready` happen on DOMContentLoaded, after every module script has registered its listeners.

The loader never locks scrolling, and never sets overflow on `html` or `body`.

## Tokens used

`--ink`, `--cream`, `--stone`, `--rust-light`, `--fs-hero`, `--fw-hero`, `--tracking-hero`, `--lh-display`, `--font-mono`, `--fs-meta`, `--fw-meta`, `--tracking-meta`, `--lh-meta`, `--tt-meta`, `--space-3`, `--page-margin-start`, `--page-margin-end`, `--dur-dissolve`, `--ease-signal`, `--dissolve-distance`, `--z-loader`.

## Theming hooks

| Hook | Default |
| --- | --- |
| `--loader-bg` | `var(--ink)` (keep it opaque: it's a Safari tint source) |
| `--loader-color` / `--loader-muted` / `--loader-accent` | `var(--cream)` / `var(--stone)` / `var(--rust-light)` |
| `--loader-duration` | `var(--dur-dissolve)` (the script reads it too) |
| `--loader-quiet-duration` | `200ms` |
| `--loader-grain-size` | `180px` (grain tile size) |

## Events

| Direction | Event | Detail |
| --- | --- | --- |
| listens | `site:background-ready` | `{ mode }` |
| dispatches | `site:ready` | none, exactly once per page |

Code that needs `site:ready` should first check `document.documentElement.hasAttribute('data-ready')`.

## Files and dependencies

`Loader.astro`, `loader.css`, `loader.ts` (`initLoader()`, `MIN_MS`, `CAP_MS`). It imports `glitch` from `src/core/motion/glitch` and `LOADED_STORAGE_KEY` from `src/core/capabilities`. It does not import any other module.
