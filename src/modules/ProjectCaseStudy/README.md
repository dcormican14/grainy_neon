# ProjectCaseStudy

One project page: a back link, the title (`<h1>` at `--fs-h1`), the summary, a meta column (role, year, status, stack, links) that sticks beside the content on desktop, the outcome as a large statement, the wireframe cover art, then the rendered Markdown in the reading column, ending with a large "Next project" link.

The Markdown body arrives through the default slot. The reset zeroes all margins, so the module adds prose flow spacing (`> * + *`), heading rhythm, list markers, inline code, code blocks (the only tinted background, a subtle ink-lighter), blockquotes and links.

## Usage

```astro
---
const { Content } = await render(entry);
---
<ProjectCaseStudy {...entry.data} colorway={entry.data.colorway ?? entry.data.order % 4}
  next={{ title: 'Mournshire', href: '/projects/mournshire' }}>
  <Content />
</ProjectCaseStudy>
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `title`, `summary`, `role`, `year` | `string` | required | |
| `stack` | `string[]` | required | |
| `status` | `string` | — | |
| `links` | `{ repo?, live? }` | `{}` | |
| `outcome` | `string` | — | Large statement under the summary. |
| `art` | `Shape` | required | A wireframe shape from core/wireframe (`torus`, `globe`). Decorative, transparent, no box; accent is teal for colorways 1 and 2, rust otherwise. |
| `colorway` | `number` | `0` | `data-colorway`; 1 and 2 switch the text accent to teal-light (one accent per view). |
| `next` | `{ title, href }` | — | "Next project" navigation. |
| `back` | `{ label, href }` | `All projects → /#projects` | |
| `kicker` | `string` | `'Case study'` | |

Slot: default, the rendered Markdown.

## Root attributes

`<article id="case-study" data-section="case-study" data-colorway="…" aria-labelledby="case-study-title" data-module="project-case-study">`

## Tokens used

Type tokens (`--fs-h1`, `--fs-h2`, meta tokens), `--measure`, `--cream`, `--stone`, `--rust-light`, `--teal-light`, `--ink`, `--space-1…5`, `--ease-signal`, `--dur-dissolve`, `--rail-size` and `--rail-inset` (mobile bottom clearance for the floating toggles), grid tokens incl. `--col-wide`.

## Theming hooks

- `--case-study-accent` (rust-light, or teal-light for colorways 1–2).
- `--case-study-code-bg`, `--case-study-lead-size`, `--case-study-ratio`, `--case-study-grain`.

## Events

None. `project-case-study.ts` glitches the "Next project" title on hover/focus. The cover art turns as it scrolls past (core/wireframe).

## Dependencies

- `src/core/motion/glitch.ts`, `astro:assets`.
- Uses CSS `subgrid` for the header and next-project rows.
- Code blocks: `astro.config.mjs` sets Shiki's `css-variables` theme, so Shiki writes `var(--astro-code-*)` inline; the module maps those variables to the palette on `.case-study__prose` (keywords and constants in `--case-study-accent`, comments and punctuation in `--stone`, the rest cream). No `!important`. If this module is copied into another project, set the same theme there.
