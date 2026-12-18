# ContactBlock

The closing section: a display-size opener ("Let's talk."), a lead line, the email address with a copy button, GitHub/LinkedIn links in the meta column, a short form, and an optional mono colophon line at the very end.

On desktop the colophon sits in the reading column (`--col-body`), not `--col-wide`: columns 10–12 carry the background glow.

## Behaviour

- **Copy email:** Clipboard API (`navigator.clipboard.writeText`, secure contexts), falling back to selecting the address and `execCommand('copy')`, and finally to leaving it selected with a "press Ctrl+C / ⌘C" hint. The result goes to a mono status line (`role="status"`, `aria-live="polite"`). The button is `hidden` in the HTML and only revealed by the script, so it never appears without JS.
- **Form, `formEndpoint` set:** POSTs `{ name, email, message }` as JSON with `fetch`; the status line reads `Sending…` → `Sent…` or `Not sent (reason)…` with the email address. The submit button is disabled while sending.
- **Form, `formEndpoint` empty:** opens a `mailto:` link with the subject (`subject` + the sender's name) and the body (message + sender) prefilled, and says so in the status line.
- **No JS:** the form has `action="mailto:…"`, `method="post"` and `enctype="text/plain"`, so submitting still hands the fields to the visitor's email app. The hint line explains which path is used.
- Fields have real `<label>`s, `required`, `autocomplete`, `maxlength`; flat underline style (no boxes), visible focus ring, `:user-invalid` underline in the accent; 44 px minimum targets.

## Usage

```astro
<ContactBlock kicker="04 / Contact" email={profile.email} formEndpoint={profile.formEndpoint}
  intro="Open to full-time roles…"
  links={[{ label: 'GitHub', href: profile.github }, { label: 'LinkedIn', href: profile.linkedin }]}
  colophon={{ text: '© 2026 Dylan Cormican · Built with Astro' }} />
```

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `title` | `string` | `"Let's talk."` |
| `kicker` | `string` | — |
| `intro` | `string` | — |
| `email` | `string` | required |
| `formEndpoint` | `string` | `''` (mailto fallback) |
| `links` | `{ label, href }[]` | `[]` |
| `subject` | `string` | `'Hello from your website'` |
| `colophon` | `{ text, linkLabel?, href? }` | — |
| `id` | `string` | `'contact'` |
| `colorway` | `number` | `3` |

## Root attributes

`<section id="contact" data-section="contact" data-colorway="3" aria-labelledby="contact-title" data-module="contact-block" data-endpoint data-email data-subject>`

## Tokens used

`--fs-hero`, `--fw-hero`, `--tracking-hero`, `--fs-h2`, `--fw-h2`, `--tracking-h2`, `--lh-heading`, `--fs-body`, `--lh-body`, meta type tokens, `--cream`, `--stone`, `--rust-light`, `--ink`, `--rail-radius`, `--focus-ring`, `--focus-offset`, `--space-1…5`, `--ease-signal`, grid tokens.

## Theming hooks

- `--contact-block-accent` (default `var(--rust-light)`): email link, submit fill (ink label on it), errors.
- `--contact-block-title-size` (default `var(--fs-hero)`), `--contact-block-lead-size`, `--contact-block-field-line`.

## Events

None dispatched or listened to.

## Dependencies

None beyond tokens and the Motion API attributes. Script: `contact-block.ts` (found via `[data-module="contact-block"]`, `[data-copy-email]`, `[data-email-text]`, `[data-copy-status]`, `[data-contact-form]`, `[data-form-status]`, `[data-submit]`). Bottom padding clears the mobile rail toggle and the home indicator.
