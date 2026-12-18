# ResumeDownload

A "Download PDF" action (with `download`) plus a link to the HTML resume page, with a mono label in the meta column. Not a section of its own: place it directly after `ExperienceTimeline` (the home page groups the two with a `--space-4` gap).

## Usage

```astro
<ResumeDownload fileName="dylan-cormican-resume.pdf" />
```

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `pdfHref` | `string` | `'/resume.pdf'` |
| `fileName` | `string` | `'resume.pdf'` (the browser's suggested file name) |
| `htmlHref` | `string` | `'/resume'` |
| `label` | `string` | `'Resume'` |
| `note` | `string` | `'PDF · Letter · selectable text'` |

## The PDF

`public/resume.pdf` is generated from the `/resume` page (real HTML with print styles) by `scripts/build-resume-pdf.mjs`, using Playwright's `page.pdf()` with `tagged: true` and `outline: true`, so it's a tagged, text-based PDF that applicant tracking systems can read.

```sh
npm run build                 # builds /resume
npm run resume:pdf            # prints it to public/resume.pdf (options: --outDir, --port, --out)
npm run build                 # rebuild, so dist/ ships the refreshed PDF
```

`public/` is copied into the build output, so **the build must be rerun after regenerating the PDF** for the new file to be deployed. Regenerate whenever `experience.json`, `profile.json` or the projects change.

## Root

`<div class="resume-download" data-module="resume-download">` (no `data-section`).

## Tokens used

`--fs-h2`, `--fw-h2`, `--tracking-h2`, `--lh-heading`, meta type tokens, `--cream`, `--stone`, `--rust-light`, `--space-1…2`, `--ease-signal`, grid tokens.

## Theming hooks

- `--resume-download-accent` (default `var(--rust-light)`).

## Events / dependencies

None. No script. `data-reveal` on the actions.
