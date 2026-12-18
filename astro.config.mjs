// @ts-check
import { defineConfig } from 'astro/config';

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  // Used for canonical URLs and Open Graph tags (Astro.site).
  site: 'https://dylancormican.com',
  output: 'static',

  markdown: {
    shikiConfig: {
      // Shiki's CSS-variables theme: code blocks get `var(--astro-code-*)`
      // instead of hard-coded colours, and ProjectCaseStudy maps those
      // variables to the ink/cream palette (project-case-study.css).
      theme: 'css-variables',
    },
  },

  vite: {
    server: {
      watch: {
        // Scratch output, build output and test artefacts must never trigger a
        // dev-server reload.
        ignored: ['**/.tmp/**', '**/dist/**', '**/test-results/**', '**/playwright-report/**'],
      },
    },
  },
});
