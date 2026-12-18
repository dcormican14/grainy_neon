import { defineConfig } from '@playwright/test';

/**
 * Launch-checklist suite. Runs against the BUILT site:
 *
 *   npm run build && npm test
 *
 * The web server is scripts/serve-dist.mjs (a dependency-free static server
 * over dist/, with 404.html for unknown paths), not `astro preview`, so a test
 * run never competes with a preview or dev server and is stopped cleanly.
 * Browsers: the installed Google Chrome (`channel: 'chrome'`); nothing is
 * downloaded. Set PORT to move the server off 4344.
 */
const PORT = Number(process.env.PORT || 4344);
const BASE = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: true,
  // WebGL tests share one GPU; a few workers are plenty and keep timings honest.
  workers: process.env.CI ? 2 : 4,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: BASE,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chrome' }],
  webServer: {
    command: `node scripts/serve-dist.mjs --dir dist --port ${PORT}`,
    url: `${BASE}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
