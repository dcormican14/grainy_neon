/**
 * Capability tiers (build contract, "Root attributes on <html>").
 *
 * The tier is detected ONCE, by an inline script in <head> that runs before
 * first paint (DocumentLayout emits `TIER_SCRIPT` with
 * `<script is:inline set:html={TIER_SCRIPT} />`). It sets on <html>:
 *   - class `js`               JavaScript runs (CSS for no-JS uses `html:not(.js)`)
 *   - `data-tier`              `static` | `lite` | `full` (absent = treat as `static`)
 *   - class `loaded`           repeat visit in this session (sessionStorage `gn:loaded`)
 * Everything else reads `document.documentElement.dataset.tier` (or `getTier()`)
 * instead of detecting again.
 *
 * Detection order (contract):
 *   1. `?tier=static|lite|full` URL override (testing) wins.
 *   2. `prefers-reduced-motion: reduce` -> `static`.
 *   3. No WebGL2 -> `lite` (the probe context is released via WEBGL_lose_context).
 *   4. `navigator.deviceMemory` <= 4 when defined, or
 *      `navigator.hardwareConcurrency` <= 4 when defined -> `lite`.
 *      Undefined (or 0) values never downgrade.
 *      TODO(verify on a real iPhone): Safari may report a low
 *      `hardwareConcurrency` (it has historically clamped/rounded the value for
 *      fingerprinting resistance) and does not implement `deviceMemory`, so
 *      capable iPhones could land in `lite`. Check the value on current iOS
 *      before launch and relax rule 4 for WebKit if needed.
 *   5. Otherwise -> `full`.
 *
 * Single source of truth: the detection itself lives in
 * `./capabilities.detect.js`, a tiny plain-JS file. It is imported twice:
 * as a normal module (for `detectTier()` at runtime) and as `?raw` text (for the
 * inline head script), so the logic is never duplicated. That file is shipped
 * verbatim inside <head>: keep it free of comments, end every statement with a
 * semicolon (newlines are stripped below), and use ES5 syntax.
 */
import { detectTier as detectTierImpl } from './capabilities.detect.js';
import detectSource from './capabilities.detect.js?raw';

export type Tier = 'static' | 'lite' | 'full';

export const TIERS: readonly Tier[] = ['static', 'lite', 'full'];

/** sessionStorage key the Loader sets after its first exit; the head script reads it. */
export const LOADED_STORAGE_KEY = 'gn:loaded';

export function isTier(value: unknown): value is Tier {
  return typeof value === 'string' && (TIERS as readonly string[]).includes(value);
}

/**
 * Runs the contract's detection order now. Prefer `getTier()`, which reads the
 * value the head script already set; call this only outside DocumentLayout.
 */
export function detectTier(win: Window = window): Tier {
  return detectTierImpl(win) as Tier;
}

/**
 * The page's capability tier. Reads `data-tier` set by the inline head script;
 * if it is missing (page not rendered through DocumentLayout) it detects now
 * and stores the result. On the server it returns `static`.
 */
export function getTier(): Tier {
  if (typeof document === 'undefined') return 'static';
  const root = document.documentElement;
  const current = root.dataset.tier;
  if (isTier(current)) return current;
  const tier = detectTier(window);
  root.dataset.tier = tier;
  return tier;
}

/**
 * Inline <head> script (classic, synchronous, runs before first paint).
 * Emit it with: `<script is:inline set:html={TIER_SCRIPT} />`.
 */
export const TIER_SCRIPT: string = /* #__PURE__ */ buildTierScript();

// Wrapped in a function marked pure so client bundles that import getTier()
// tree-shake the raw source string away.
function buildTierScript(): string {
  const detect = detectSource.replace(/^\s*export\s+/m, '').replace(/\s*\n\s*/g, '').trim();
  return (
    '(function(d){' +
    detect +
    'var r=d.documentElement,t="static";r.classList.add("js");' +
    'try{t=detectTier(window)}catch(e){}' +
    'r.setAttribute("data-tier",t);' +
    `try{if(sessionStorage.getItem(${JSON.stringify(LOADED_STORAGE_KEY)}))r.classList.add("loaded")}catch(e){}` +
    '})(document);'
  );
}
