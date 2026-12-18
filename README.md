# grainy_neon

Dylan Cormican's personal portfolio: one continuous, document-like page (hero, About, Projects, Experience, Contact) plus a case-study page per project, a printable resume page and a 404. It is set like an editorial spread (huge heavy type, cream on washed black, no boxes) over a single fixed WebGL2 "grainy neon" gradient that glows only at the page edges, so the reading column stays dark.

The site scrolls natively on every device (no scroll-jacking), keeps iPhone Safari's bars dark, and works with JavaScript off. WebGL, smooth scrolling and motion are layered on top when the device can handle them and the visitor hasn't asked for reduced motion.

Design and decisions: [`.docs/`](.docs/). Start with [`.docs/Personal website architecture.md`](.docs/Personal%20website%20architecture.md) (the design source of truth) and [`.docs/build-contract.md`](.docs/build-contract.md) (interfaces between the parts, plus integration notes).

## Stack

| Part | Choice |
| --- | --- |
| Framework | [Astro](https://astro.build) 7, static output (`dist/`), TypeScript |
| Styling | Plain CSS with cascade layers and custom properties (`src/styles/tokens.css`) |
| Background | One raw WebGL2 fragment shader on a fixed canvas, plus a CSS gradient and grain baseline |
| Smooth scroll | [Lenis](https://github.com/darkroomengineering/lenis), desktop wheel only (`syncTouch: false`) |
| Scroll effects | CSS scroll-driven animations (`animation-timeline: view()`) |
| Page transitions | Cross-document view transitions (`@view-transition`) |
| Fonts | Figtree and JetBrains Mono, self-hosted variable WOFF2 (Latin subset, OFL) |
| Tests | [Playwright Test](https://playwright.dev) against the built site, using the installed Google Chrome |

GSAP and ScrollTrigger are installed but switched off (`LOAD_SCROLLTRIGGER = false` in `src/core/scroll/scroll.ts`) to keep the home page under its 60 KB JavaScript budget. Flip the switch to use them for scroll-linked timelines; see `src/core/scroll/README.md`.

## Commands

Node 22.23.4 or later (Astro 7's `engines`; an even-numbered LTS release is safest). Install once with `npm install`. Tests and the PDF/OG scripts drive the **installed Google Chrome** (Playwright `channel: 'chrome'`); no browser download is needed.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server at http://localhost:4321 (Vite ignores `.tmp/`, `dist/` and test output) |
| `npm run build` | Static build into `dist/` |
| `npm run preview` | Serve `dist/` with Astro's preview server |
| `npm run check` | `astro check`: TypeScript and Astro diagnostics (expect 0 errors) |
| `npm test` | Launch-checklist suite (Playwright) against `dist/`. **Run `npm run build` first.** |
| `npm run resume:pdf` | Print `/resume` from `dist/` to `public/resume.pdf` (tagged, text-based PDF) |
| `npm run og:image` | Render `/dev/og` from `dist/` to `public/og-image.png` (1200 × 630) |
| `npm run serve:dist` | Serve `dist/` on http://127.0.0.1:4340 with the small static server the tests use |

`public/` is copied into the build, so after `resume:pdf` or `og:image`, run `npm run build` again to ship the new file:

```sh
npm run build && npm run resume:pdf && npm run og:image && npm run build
```

Regenerate the PDF whenever `src/content/experience.json`, `profile.json` or the projects change, and the OG image whenever the name or role changes.

### Test suite

`playwright.config.ts` starts `scripts/serve-dist.mjs` (a dependency-free static server over `dist/` that gzips text and serves `404.html` for unknown paths) on port 4344. It reuses a server already running there, except on CI. The suite lives in `tests/`:

| Spec | Checks |
| --- | --- |
| `root-colors` | `html`, `body` and the background wrapper compute to `rgb(21, 20, 19)` on every page, both viewports, every tier and without JS; the glow actually paints behind the opaque body |
| `safari` | No transparent fixed element touching an edge across ≥ 70 % of the width; nothing fixed inside a transformed ancestor; the loader and mobile rail panel end at `display: none`; panel opens opaque and closes on Escape, outside tap and selection |
| `no-js` | Every `[data-reveal]` and all content at opacity 1, CSS background present, no loader, no canvas, mailto form action |
| `reduced-motion` | Tier `static`, native scroll, reveals finished without scrolling, no glitch, shader frame frozen |
| `tiers` | `?tier=full\|lite\|static` → background mode, canvas, Lenis; the background moves only while scrolling |
| `loader` | Gone (`display: none`, `data-ready`) by 2.5 s after navigation start in every tier; never shown again in the session |
| `keyboard` | Skip link first and focuses `main`; every link and control reachable with Tab and shows a focus ring; Enter on a rail item scrolls and sets `aria-current`; form filled and submitted by keyboard; mobile rail by keyboard |
| `semantics` | One `h1`, no skipped levels, alt text, canvas and decoration `aria-hidden`, landmarks, OG image 1200×630, resume PDF, 404 status |
| `contrast` | Every visible text run against the **brightest** live-background pixel under it (WebGL and CSS tiers, desktop and phone, all pages): 4.5:1 small, 3:1 large. Includes a self-check proving it catches text placed in the glow |
| `layout` | Small text stays in grid columns 1–9 at 768–1920 px; on phones, the end of every page scrolls clear of the floating controls |
| `glitch` | At most 2 glitch bursts in any 1 s window under a hover storm (WCAG 2.3.1) |
| `budget` | Gzipped JS on the home page (full tier, desktop) < 60 KB, with a per-file breakdown in the output |
| `console` | No console errors on any page in any tier and viewport, plus a view-transition round trip |

## Folder structure

```
src/
  styles/        tokens.css (the only shared design values), base.css (reset, layer order, Safari rules)
  core/          services that render nothing visible (or only the background)
    capabilities.ts, capabilities.detect.js   tier detection (inline <head> script)
    background/  fixed WebGL2 shader + CSS fallback        (README.md)
    scroll/      Lenis, scroll spy, progress/velocity bus  (README.md)
    motion/      grain dissolve, glitch reveal, glitch     (README.md)
  modules/       one folder per visible element: Name.astro, name.css, name.ts?, README.md
    Loader, IconRail, Hero, AboutBlock, ProjectList, ProjectCaseStudy,
    ExperienceTimeline, ResumeDownload, WritingList, ContactBlock
  layouts/       DocumentLayout.astro (head, shell modules, <main>)
  pages/         index, projects/[slug], resume, 404; dev/ holds noindex test benches
  content/       profile.json, experience.json, projects/*.md (content data, schema in content.config.ts)
  core/wireframe/ original 3D wireframe cover art (inline SVG, turns as you scroll)
public/          fonts/, favicon.svg, resume.pdf, og-image.png (both generated)
scripts/         build-resume-pdf.mjs, build-og-image.mjs, serve-dist.mjs
tests/           the Playwright suite
.docs/           architecture, build contract, research reports
```

### Layer rules

**tokens → core services → modules → pages.** Each layer may import only from the layers below it.

- **Modules never import other modules.** They talk through `site:*` CustomEvents on `document` (`site:ready`, `site:section-change`, `site:scroll-to`…; the full table is in the build contract) and find their elements with `data-module="…"`, never by class.
- Every stylesheet sits in a cascade layer, declared once: `@layer reset, tokens, base, core, modules, pages, utilities;`. Pages win over modules, modules over core, and nobody needs `!important`.
- Classes are BEM with the module name as prefix (`.icon-rail__item--active`). Other code changes a module only through its `--module-*` custom-property hooks.
- Pages only place modules and pass them content data.
- Desktop layout rule: small text (under 24 px) stays in grid columns 1–9. Columns 10–12 carry the background glow (`npm test` enforces this).
- Safari rules: `html`, `body`, the background wrapper and every overlay are opaque `--ink`; overlays close with `display: none`; nothing fixed inside a transformed ancestor; never `overflow: hidden` on `html`/`body`.

## Owner TODO

Search for `TODO(owner)` and `_todo` to find them all.

- [ ] `src/content/profile.json`: `formEndpoint` is empty, so the contact form opens a prefilled `mailto:`. Create a Formspree form for contact@dylancormican.com and paste its endpoint (`https://formspree.io/f/<id>`).
- [ ] `src/content/experience.json`: location of the 2023 HP internship.
- [ ] `public/resume.pdf`: currently generated from the site's data (`npm run resume:pdf`). Replace it with your own PDF when it's ready, and from then on **don't run `npm run resume:pdf`**, which would overwrite it. The prompt for writing it is in `.docs/resume-prompt.md`.
- [ ] After changing profile or experience content: `npm run build && npm run og:image && npm run build` (plus `npm run resume:pdf` only while the PDF is still the generated one).
- [ ] Optional: analytics (none is installed; the plan was a cookie-free provider).

## Projects

Each project is a Markdown file in `src/content/projects/` (the file name is the URL slug). Cover art is not an image: set `art` to one of the wireframe shapes in `src/core/wireframe/geometry.ts` (`torus`, `globe`); add a new shape there to give a new project its own. For work with no public repo or site, `links.announcement` links a public write-up instead.

## Adding the Writing section

`WritingList` is built but not placed (the plan is to add it once there are 2–3 posts).

1. Write the posts (for example a `writing` content collection in `src/content.config.ts` plus `src/pages/writing/[slug].astro`, reusing `ProjectCaseStudy` or a similar module for the article layout).
2. In `src/pages/index.astro`, uncomment the `WritingList` import and the `<WritingList … />` block between Experience and Contact, pass the real posts, and renumber the kickers (`04 / Writing`, `05 / Contact`).
3. Add `{ id: 'writing', label: 'Writing', icon: 'writing' }` after Experience in `DEFAULT_ITEMS` in `src/modules/IconRail/items.ts` (the icon is already drawn).
4. `npm run build && npm test`.

## Deployment

The build is a plain static folder: deploy `dist/` to any static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages, S3 plus CloudFront…). No adapter or server is needed.

- Build command `npm run build`, output directory `dist`.
- Serve `404.html` for unknown paths (most hosts do this automatically).
- Enable gzip or Brotli for HTML, CSS, JS and SVG (most hosts do this by default).
- Set `site` in `astro.config.mjs` first.

## Manual device checklist (can't be automated)

`npm test` covers the browser-checkable launch items in Chrome. These need real devices, and Safari's tinting rules are undocumented and change between point releases, so **rerun the iPhone items after every iOS update**:

- [ ] **Real iPhone on iOS 26.x and on iOS 27.x, Safari tab.** On every page: load at the top, scroll until the toolbar collapses and back, overscroll (bounce) at the top and the bottom, rotate. The bars and the bounce area must stay `#151413`, never white.
- [ ] **Safari settings:** repeat with light and dark system mode, with the Bottom tab layout and the Compact (or Top) layout, and with Settings → Safari → "Allow Website Tinting" on and off.
- [ ] **Overlays:** open and close the mobile rail and submit the contact form (the mailto opens Mail). After each, the bars must return to `#151413`. Swipe back after navigating to a case study.
- [ ] **Home Screen install:** Share → Add to Home Screen, cold-launch it, and check the top inset, that there is no blur or scrim, and no gap at the bottom.
- [ ] **Low Power Mode** on the iPhone, and a **mid-range Android phone**: the shader should hold its frame rate while scrolling, and the canvas must not reallocate (no flash) when the toolbar collapses.
- [ ] **Safari `hardwareConcurrency` caveat** (`src/core/capabilities.ts`): tier detection drops to `lite` when `navigator.hardwareConcurrency` ≤ 4. Safari has historically reported a clamped or low value, and it doesn't implement `deviceMemory`, so a capable iPhone could get the CSS background instead of WebGL. In Web Inspector, check `navigator.hardwareConcurrency` and `document.documentElement.dataset.tier` on current iPhones; if they land in `lite`, relax rule 4 for WebKit in `src/core/capabilities.detect.js`.
- [ ] **Web Inspector** (Mac Safari → Develop → your iPhone): `html` and `body` compute to `#151413`, no transparent fixed element touches an edge, nothing fixed sits inside a transformed ancestor.
- [ ] **VoiceOver** on iPhone and a desktop screen reader: the rail, the skip link and the form read sensibly.
- [ ] **Lighthouse on a real mid-range phone over 4G** (the automated run is simulated throttling on a desktop).
