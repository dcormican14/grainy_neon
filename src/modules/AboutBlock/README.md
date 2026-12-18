# AboutBlock

The About section: a section opener (`<h2>` at `--fs-h1`), bio paragraphs in the reading column (the first is set as a lead), and mono margin notes in the meta column like footnotes in a printed page. On phones the notes follow the bio as a compact two-column list.

## Usage

```astro
<AboutBlock
  kicker="01 / About"
  title="Interfaces with an engine underneath."
  paragraphs={profile.bio}
  notes={[{ label: 'Currently', value: 'Open to full-time roles' }, { label: 'Based in', value: 'Boston, MA' }]}
/>
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `title` | `string` | required | The `<h2>`; sentence case. |
| `kicker` | `string` | — | Mono label above the opener. |
| `paragraphs` | `string[]` | required | First paragraph gets the lead size. |
| `notes` | `{ label, value }[]` | `[]` | Rendered as a `<dl>` in the meta column. |
| `id` | `string` | `'about'` | Title id is `${id}-title`. |
| `colorway` | `number` | `0` | |

## Root attributes

`<section id="about" data-section="about" data-colorway="0" aria-labelledby="about-title" data-module="about-block">`

## Tokens used

`--fs-h1`, `--fw-h1`, `--tracking-h1`, `--lh-display`, `--measure`, `--fs-meta`, `--fw-meta`, `--tracking-meta`, `--tt-meta`, `--lh-meta`, `--font-mono`, `--cream`, `--stone`, `--rust-light`, `--space-1…4`, grid tokens (`--grid-columns`, `--grid-gutter`, `--page-margin-start/-end`, `--col-opener`, `--col-body`, `--col-meta`).

## Theming hooks

- `--about-block-accent` (default `var(--rust-light)`): note labels.
- `--about-block-lead-size`: lead paragraph size.

## Events

None. No script.

## Dependencies

Motion API attributes only: `data-reveal="glitch"` on the opener, `data-reveal` on paragraphs and notes.
