# IconRail

Site navigation. On desktop (≥ 768 px), a vertical stack of 44 px rounded squares is fixed to the left edge and vertically centred, with no background strip. On mobile (< 768 px), a single toggle square sits bottom-left and opens the same stack upward, with labels visible.

```astro
<IconRail variant="home" github={profile.github} linkedin={profile.linkedin} />
<IconRail variant="case-study" github={profile.github} linkedin={profile.linkedin} />
```

DocumentLayout renders it, so pages normally pass `railVariant` / `railItems` to the layout instead.

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `variant` | `'home' \| 'case-study'` | `'home'` | `home`: items link to `#id` and scroll in-page. `case-study`: a back arrow comes first, and the items link to `/#id`. |
| `items` | `readonly RailItem[]` | `DEFAULT_ITEMS` | `{ id, label, icon?, href? }` from `items.ts`. `id` is the home-page section id. |
| `github` | `string` | none | External link at the bottom of the rail (smaller square, new tab). Omitted when empty. |
| `linkedin` | `string` | none | Same as `github`. |
| `backHref` | `string` | `'/'` | Target of the case-study back arrow. |

Default items: Home → `#top`, About → `#about`, Projects → `#projects`, Experience → `#experience`, Contact → `#contact`.

### Adding Writing

Once there are posts and `WritingList` is placed on the home page (section id `writing`), add this entry after Experience in `DEFAULT_ITEMS` in `items.ts`:

```ts
{ id: 'writing', label: 'Writing', icon: 'writing' },
```

Alternatively, pass the full list once through `DocumentLayout`'s `railItems`. The `writing` icon is already drawn.

## Behaviour

- **Home variant:** clicking an item (mouse, tap or Enter) calls `preventDefault()` and dispatches `site:scroll-to { target }`, where the target is `'top'` for Home and `'#about'` etc. for the rest. core/scroll then scrolls, moves focus to the section heading and updates the hash. Without JS, the anchors just work.
- **Active item:** set from `site:section-change { id }`. It gets a rust fill, `aria-current="true"` and `.icon-rail__item--active`. On init the rail derives a first value from the layout, in case the scroll spy reported before this script ran.
- **Labels (desktop):** they slide out to the right on hover and on `:focus-visible` (opacity plus translate), with one `glitch()` burst from core/motion. Glitch is a no-op unless the tier is full and reduced motion is off.
- **Mobile panel:** the panel is a `popover`, and the toggle uses `popovertarget`. Escape and outside taps close it natively, it lives in the top layer (so it never sits inside a transformed ancestor), and it is `display: none` when closed. The script adds `aria-expanded`, focuses the first item on open, closes the panel on selection, and returns focus to the toggle on Escape, an outside tap on plain content, or the toggle. A selection leaves focus to core/scroll, which focuses the chosen section. Browsers without the Popover API get the same behaviour through a `data-open` fallback. Without JS (on browsers with popover support), the toggle still opens and closes the panel.
- **Breakpoint change:** an open panel closes when the viewport grows past 767.98 px.

## Accessibility

`<nav aria-label="Sections">` contains a `<ul role="list">` of links. Each link has an `aria-label` equal to its visible label. External links say "(opens in a new tab)" and use `rel="noopener"`. Icons are `aria-hidden` inline SVG with 1.75 px strokes in `currentColor`. Inactive icons are `--stone` on the lifted-ink square (≈ 4.6:1); active icons are `--cream` on `--rust` (≈ 4.6:1). Focus uses the global `--focus-ring`. The mobile toggle is a 44 px target.

## Safari

- The desktop rail is a transparent column only 44 px wide, so it never tints the bars.
- The mobile toggle is a single 44 px square inset by `--rail-inset` plus `env(safe-area-inset-*)`.
- The open panel is narrow (< 70 % of the width), opaque `--ink`, and closes with `display: none`. Its feathered edge is a `box-shadow`, which is not a sampled background colour.

## Tokens used

`--rail-size`, `--rail-radius`, `--rail-inset`, `--space-1..3`, `--ink`, `--cream`, `--stone`, `--rust`, `--rust-light`, `--font-mono`, `--fs-meta`, `--fw-meta`, `--tracking-meta`, `--lh-meta`, `--tt-meta`, `--ease-signal`, `--dissolve-distance`, `--z-rail`, `--focus-ring` (via base.css).

## Theming hooks

| Hook | Default |
| --- | --- |
| `--icon-rail-size` | `var(--rail-size)` |
| `--icon-rail-radius` | `var(--rail-radius)` |
| `--icon-rail-inset` | `var(--rail-inset)` |
| `--icon-rail-gap` / `--icon-rail-group-gap` | `var(--space-1)` / `var(--space-3)` |
| `--icon-rail-external-size` | `calc(var(--icon-rail-size) - 0.5rem)` |
| `--icon-rail-icon-size` | `1.25rem` |
| `--icon-rail-square` / `--icon-rail-square-hover` | `--ink` mixed with 8 % / 14 % `--cream` |
| `--icon-rail-icon` / `--icon-rail-icon-hover` | `var(--stone)` / `var(--cream)` |
| `--icon-rail-active` / `--icon-rail-active-icon` | `var(--rust)` / `var(--cream)` |
| `--icon-rail-label-color` | `var(--cream)` |
| `--icon-rail-panel-bg` | `var(--ink)` |

## Events

| Direction | Event | Detail |
| --- | --- | --- |
| listens | `site:section-change` | `{ id, colorway }` (only `id` is used) |
| dispatches | `site:scroll-to` | `{ target: 'top' \| '#id' }` |

## Files and dependencies

`IconRail.astro` (markup), `icon-rail.css`, `icon-rail.ts` (behaviour, `initIconRail()`), and `items.ts` (icons, `RailItem`, `DEFAULT_ITEMS`). It imports `glitch` from `src/core/motion/glitch`. It relies on core/scroll for `site:scroll-to` and `site:section-change`. It does not import any other module.
