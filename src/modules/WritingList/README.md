# WritingList

A list of posts: the date (and optional reading time) in the mono meta column, the title at `--fs-h2` linking to the post, and a one-line summary. Posts are sorted newest first. Shows `emptyText` when the list is empty.

**Not placed yet.** Per the build contract, the Writing section stays off the home page until there are 2–3 posts. To add it:

1. In `src/pages/index.astro`, uncomment the `WritingList` import and the `<WritingList … />` block (between Experience and Contact), and pass real posts.
2. Add a Writing entry to the icon rail's items (shell agent's `src/modules/IconRail/items.ts`) targeting `#writing`.

## Usage

```astro
<WritingList kicker="04 / Writing" title="Notes and write-ups"
  posts={[{ title: 'How the shader keeps a quiet zone', href: '/writing/quiet-zone', date: '2027-01-15', summary: 'One line.', readingTime: '6 min read' }]} />
```

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `title` | `string` | required |
| `kicker` | `string` | — |
| `posts` | `{ title, href, date /* YYYY-MM-DD */, summary?, readingTime? }[]` | required |
| `emptyText` | `string` | `'Nothing published yet.'` |
| `id` | `string` | `'writing'` |
| `colorway` | `number` | `2` |

## Root attributes

`<section id="writing" data-section="writing" data-colorway="2" aria-labelledby="writing-title" data-module="writing-list">`

## Tokens used

`--fs-h1`, `--fw-h1`, `--tracking-h1`, `--lh-display`, `--fs-h2`, `--fw-h2`, `--tracking-h2`, `--lh-heading`, meta type tokens, `--measure`, `--cream`, `--stone`, `--teal-light`, `--space-1…4`, grid tokens.

## Theming hooks

- `--writing-list-accent` (default `var(--teal-light)`).

## Events / dependencies

None. No script. Motion API attributes only. Uses CSS `subgrid`.
