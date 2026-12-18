# Hero

The top of the home page: the page's only `<h1>` (the name at `--fs-hero`), a role line, mono meta, and one big numeral set as a graphic. Fills the first screen with `100svh` (never `100vh`) and respects safe areas.

## Usage

```astro
---
import Hero from '../modules/Hero/Hero.astro';
---
<Hero
  name="Dylan Cormican"
  role="Software engineer building fast, careful interfaces…"
  kicker="Portfolio · 2026"
  meta={['Boston, MA', 'Open to full-time roles']}
  figure={{ value: '04', spoken: 'four', label: 'Selected projects, 2024–2026' }}
/>
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `name` | `string` | required | Rendered as the `<h1>`. Breaks per word (`inline-size: min-content`). |
| `role` | `string` | required | One line, set at `--fs-h2` weight 500 in the body column. |
| `meta` | `string[]` | `[]` | Mono items in the meta column (location, availability). |
| `kicker` | `string` | — | Mono line at the top. |
| `figure` | `{ value, label, spoken? }` | — | The numeral graphic. `value` is `aria-hidden`; `spoken` (or `value`) is read instead. On desktop it sits in columns 6–9, right-aligned to the end of the reading column (columns 10–12 carry the background glow, where the stone caption would lose contrast); the caption wraps under the numeral on narrow desktops. |
| `id` | `string` | `'top'` | Section id; also `data-section`. Title id is `${id}-title`. |
| `colorway` | `number` | `0` | `data-colorway` for the shader. |

## Root attributes

`<section id="top" data-section="top" data-colorway="0" aria-labelledby="top-title" data-module="hero">`

## Tokens used

`--fs-hero`, `--fw-hero`, `--tracking-hero`, `--fs-h2`, `--tracking-h2`, `--lh-heading`, `--fs-meta`, `--fw-meta`, `--tracking-meta`, `--tt-meta`, `--lh-meta`, `--font-mono`, `--cream`, `--stone`, `--rust`, `--space-1…4`, `--grid-columns`, `--grid-gutter`, `--page-margin-start/-end`, `--col-opener`, `--col-body`, `--col-meta`, `--rail-size`, `--rail-inset`.

## Theming hooks

- `--hero-accent` (default `var(--rust)`): the numeral colour. Base rust is fine here because the numeral is display size.
- `--hero-min-height` (default `100svh`).

## Events

- Listens for `site:ready` on `document` (after first checking `html[data-ready]`), then runs one `glitch()` burst on the name.

## Dependencies

- `src/core/motion/glitch.ts` (`glitch`). It's a no-op on the `static` and `lite` tiers and under reduced motion.
- Motion API attributes: `data-reveal` on the kicker, figure, role and meta.
- On phones the bottom padding clears the floating rail toggle (`--rail-size` + `--rail-inset`).
