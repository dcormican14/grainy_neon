# ExperienceTimeline

Roles, education and skills as real HTML text (readable by people, screen readers and applicant tracking systems). Dates and places hang in the mono meta column like footnotes; titles are `<h4>` at `--fs-h2`; highlights are a list with en-dash markers. Groups ("Work", "Education", "Skills") are `<h3>` mono labels. No timeline lines, dots or rules: spacing tiers separate entries (`--space-3`) and groups (`--space-4`).

## Usage

```astro
---
import experience from '../content/experience.json';
---
<ExperienceTimeline kicker="03 / Experience" title="Where I've worked and studied."
  roles={experience.roles} education={experience.education} skills={experience.skills} />
```

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `title` | `string` | required |
| `kicker` | `string` | — |
| `roles` | `{ title, org, location?, start, end, summary?, highlights? }[]` | required |
| `education` | `{ degree, school, location?, start?, end, notes? }[]` | `[]` |
| `skills` | `{ group, items: string[] }[]` | `[]` |
| `labels` | `{ roles?, education?, skills? }` | `Work`, `Education`, `Skills` |
| `id` | `string` | `'experience'` |
| `colorway` | `number` | `2` |

Dates are free text and shown as written (`Jun 2025 – Present`).

## Root attributes

`<section id="experience" data-section="experience" data-colorway="2" aria-labelledby="experience-title" data-module="experience-timeline">`

## Tokens used

`--fs-h1`, `--fw-h1`, `--tracking-h1`, `--lh-display`, `--fs-h2`, `--fw-h2`, `--tracking-h2`, `--lh-heading`, meta type tokens, `--measure`, `--cream`, `--stone`, `--rust-light`, `--space-1…4`, grid tokens.

## Theming hooks

- `--experience-timeline-accent` (default `var(--rust-light)`): group labels and list markers.

## Events

None. No script.

## Dependencies

Motion API attributes (`data-reveal`, `data-reveal="glitch"`). Uses CSS `subgrid` so entries align to the section's 12 columns. Pair it with `ResumeDownload` right after it.
