---
title: Mournshire
summary: A React component library and design system with six themes, configured from a single .mourn file and published on npm.
role: Solo project, design and engineering
year: '2025'
stack:
  - React
  - Next.js 15
  - TypeScript
  - tsup
  - CSS variables
  - Vercel
order: 2
status: Ongoing, v1.2.4 on npm
links:
  live: https://mournshire.vercel.app
  repo: https://github.com/dcormican14/templar
art: torus
outcome: Six releases on npm since October 2025, with 20 atoms, 5 molecules and a live documentation site.
colorway: 1
---

Mournshire (it started life as Templar) is a component library for React apps: buttons, inputs, menus and layout pieces that share one design language, switch between six themes at runtime and can be dropped into a project with a single install.

## Why I built it

I admired the sleek, configurable feel of design systems like Veneer and wanted to build one with my own twist. I also wanted to learn the parts of shipping software that a single app never teaches you: how npm packages are built and versioned, and how deployments actually work.

## What's in it

- **Atomic design.** Twenty atoms (Button, Dropdown, Slider, SegmentedControl, FilePicker, ProgressIndicator and more) and five molecules built from them: Navigation, a collapsible menu, an auth menu, a README viewer and an interactive component display.
- **Six themes:** light, dark, sepia light, sepia dark, high contrast and solarized dark. They are built on CSS variables and switch in real time.
- **Providers you can switch on and off.** Auth, theme, toast, loading and modal state each come from a provider, and a project turns them on and configures them in one `.mourn` file:

```json
{
  "version": "1.0",
  "providers": {
    "theme": {
      "enabled": true,
      "defaultTheme": "system",
      "availableThemes": ["light", "dark", "high-contrast"]
    },
    "toast": { "enabled": true, "maxToasts": 5, "defaultPosition": "top-right" }
  }
}
```

- **Accessibility built in:** components carry the ARIA attributes they need, and the high-contrast theme is a first-class option.

## Packaging and shipping

The library builds with tsup into both ES modules and CommonJS, with TypeScript definitions. Separate entry points (`mournshire/atoms`, `mournshire/molecules`, `mournshire/providers`, `mournshire/styles`) let an app import only what it uses. It is MIT-licensed and has had six releases on npm, from 0.1.0 in October 2025 to 1.2.4 in March 2026.

The documentation site is itself a Next.js 15 app, deployed on Vercel.

## What's next

Mournshire is still in active development.
