# ProjectList

The Projects section. Each project is a title linking to its case study, one line, the stack in mono and wireframe cover art, aligned to the grid, with the index, year, role and status hanging in the meta column. No cards, borders or boxes.

All text (title, summary, stack, outcome and the "Read the case study" link under the outcome) stays in the reading column (`--col-body`, columns 4–9 on desktop). Only the cover art extends to `--col-wide` (columns 4–12): columns 10–12 carry the background glow, which shows through the transparent wireframe.

Hover (mouse) or keyboard focus reveals more without a box: one glitch burst on the title, the outcome line brightens from stone to cream and the arrow moves. On touch devices the outcome is simply always shown.

**Cover art:** an original wireframe shape (core/wireframe), drawn as inline SVG with no box or background, in space reserved with `aspect-ratio`. The still frame is in the HTML, so it shows without JS; on the full and lite tiers it turns as it scrolls past and holds still at rest.

## Usage

```astro
<ProjectList
  kicker="02 / Projects"
  title="Selected work"
  projects={entries.map((p) => ({ href: `/projects/${p.id}`, ...p.data }))}
/>
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `title` | `string` | required | The `<h2>` opener. |
| `kicker` | `string` | — | Mono label above it. |
| `projects` | `ProjectListItem[]` | required | `{ href, title, summary, role, year, stack, status?, outcome?, art: Shape, accent?: 'warm' | 'cool' }`. Shown in the given order. |
| `linkLabel` | `string` | `'Read the case study'` | Per-project link text (the project title is appended for screen readers). |
| `id` | `string` | `'projects'` | |
| `colorway` | `number` | `1` | |

`art` names a shape in `core/wireframe/geometry.ts`. `accent` defaults to alternating rust and teal down the list.

## Root attributes

`<section id="projects" data-section="projects" data-colorway="1" aria-labelledby="projects-title" data-module="project-list">`

## Tokens used

`--fs-h1`, `--fw-h1`, `--tracking-h1`, `--lh-display`, `--fs-h2`, `--fw-h2`, `--tracking-h2`, `--lh-heading`, `--measure`, meta type tokens, `--cream`, `--stone`, `--teal-light`, `--ink`, `--space-1…4`, `--ease-signal`, `--dur-dissolve`, grid tokens incl. `--col-wide`.

## Theming hooks

- `--project-list-accent` (default `var(--teal-light)`; Projects is the cool view, so teal is its one accent).
- `--project-list-ratio` (default `16 / 10`): reserved space for the cover art.
- `--project-list-grain`: the placeholder grain image.

## Events

None dispatched or listened to. `project-list.ts` handles decode and hover.

## Dependencies

- `src/core/motion/glitch.ts` (`glitch`): no-op on static/lite tiers and under reduced motion; rate-limited page-wide.
- core/wireframe (`Wireframe`).
- Motion API attributes: `data-reveal="glitch"` on the opener, `data-reveal` on text and figures.
- Elements are found via `[data-module="project-list"]`, `[data-project-item]`, `[data-project-title]` and `img[data-decode]`; the script sets `data-decoded`.
