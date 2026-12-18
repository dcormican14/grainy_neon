/**
 * Contrast audit against the LIVE background.
 *
 * For each scroll position down the page (half a viewport at a time):
 *   1. record every visible text run: its line boxes, computed colour, size
 *      and weight (runs that are mid-reveal, i.e. effective opacity < 1, are
 *      skipped at that position and measured at a later one);
 *   2. make all text transparent (and hide images and the rail), screenshot
 *      the viewport, and decode it in the page with a 2D canvas;
 *   3. take the MAXIMUM relative luminance of the background under each line
 *      box and compute the WCAG ratio against the text colour.
 * Small text (< 24 px, or < 18.66 px bold) needs 4.5:1, large text 3:1.
 *
 * Each position is sampled twice: right after the jump (scroll velocity raises
 * the shader's grain and warp) and again once the colorway has eased in.
 * Runs on the WebGL (full) tier and the CSS (lite) tier, desktop and phone.
 * Any failure lists the worst offenders.
 */
import { expect, test, type Page } from '@playwright/test';
import { DESKTOP, MOBILE, frames, injectStyle, removeInjectedStyles, skipLoader, waitForBackground, withTier, type Tier } from './helpers';

type Box = { key: string; text: string; where: string; rgb: [number, number, number]; alpha: number; large: boolean; size: number; rects: [number, number, number, number][] };
type Result = { key: string; text: string; where: string; ratio: number; need: number; bgLum: number; size: number; color: string; alpha: number; at: string };

// Text is hidden with -webkit-text-fill-color, NOT color: several modules
// transition `color`, and toggling it would leave text mid-transition (and
// partly transparent) at the next sample.
const HIDE_TEXT = `
  *, *::before, *::after {
    -webkit-text-fill-color: transparent !important;
    text-shadow: none !important;
    text-decoration-line: none !important;
  }
  ::marker { color: transparent !important; }
  img, picture, video, svg, [data-module="icon-rail"] { visibility: hidden !important; }
`;

/** Step 1, in the page: visible text runs with their line boxes. */
function collectText(): Box[] {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const parse = (c: string): [number, number, number, number] | null => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const clipOf = (el: Element) => {
    let r = { l: 0, t: 0, r: vw, b: vh };
    for (let a: Element | null = el; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || cs.clipPath !== 'none') {
        const b = a.getBoundingClientRect();
        r = { l: Math.max(r.l, b.left), t: Math.max(r.t, b.top), r: Math.min(r.r, b.right), b: Math.min(r.b, b.bottom) };
      }
    }
    return r;
  };
  const opacityOf = (el: Element) => {
    let o = 1;
    for (let a: Element | null = el; a; a = a.parentElement) o *= Number(getComputedStyle(a).opacity);
    return o;
  };
  const describe = (el: Element) => {
    const sec = el.closest('[data-section], [data-module]');
    return `${sec?.getAttribute('data-section') ?? sec?.getAttribute('data-module') ?? 'page'} ${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : ''}`;
  };

  const out: Box[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.textContent ?? '').trim();
    if (!text) continue;
    const el = n.parentElement;
    if (!el || el.closest('script, style, noscript, template, [data-module="loader"], .background, .visually-hidden, [hidden]')) continue;
    if (el.closest('.skip-link') && document.activeElement !== el.closest('.skip-link')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility !== 'visible' || cs.display === 'none') continue;
    if (opacityOf(el) < 0.999) continue; // mid-reveal; measured at another position
    const color = parse(cs.color);
    if (!color || color[3] === 0) continue;
    const clip = clipOf(el);
    const range = document.createRange();
    range.selectNodeContents(n);
    const rects: [number, number, number, number][] = [];
    for (const r of range.getClientRects()) {
      const l = Math.max(r.left, clip.l, 0);
      const t = Math.max(r.top, clip.t, 0);
      const rr = Math.min(r.right, clip.r, vw);
      const b = Math.min(r.bottom, clip.b, vh);
      if (rr - l < 2 || b - t < 2) continue;
      // Occluded (e.g. scrolling under the fixed rail toggle or motion toggle):
      // the text is not visible there, so there is nothing to measure.
      const hit = document.elementFromPoint((l + rr) / 2, (t + b) / 2);
      if (hit && !el.contains(hit) && !hit.contains(el)) continue;
      rects.push([Math.floor(l), Math.floor(t), Math.ceil(rr), Math.ceil(b)]);
    }
    if (!rects.length) continue;
    const size = parseFloat(cs.fontSize);
    const bold = Number(cs.fontWeight) >= 700;
    out.push({
      key: `${describe(el)}|${text.slice(0, 32)}`,
      text: text.slice(0, 48),
      where: describe(el),
      rgb: [color[0], color[1], color[2]],
      alpha: color[3],
      large: size >= 24 || (bold && size >= 18.66),
      size,
      rects,
    });
  }
  return out;
}

/** Step 3, in the page: max background luminance under each box, and the ratio. */
async function measure(args: { b64: string; boxes: Box[] }) {
  const img = new Image();
  img.src = `data:image/png;base64,${args.b64}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const lin = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const u = i / 255;
    lin[i] = u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
  }
  const lum = (r: number, g: number, b: number) => 0.2126 * lin[r] + 0.7152 * lin[g] + 0.0722 * lin[b];
  return args.boxes.map((box) => {
    let max = 0;
    for (const [l, t, r, b] of box.rects) {
      for (let y = t; y < Math.min(b, c.height); y++) {
        for (let x = l; x < Math.min(r, c.width); x++) {
          const i = (y * c.width + x) * 4;
          const L = lum(d[i], d[i + 1], d[i + 2]);
          if (L > max) max = L;
        }
      }
    }
    const tl = lum(box.rgb[0], box.rgb[1], box.rgb[2]);
    // Translucent text: approximate by mixing with the background in linear light.
    const textL = box.alpha * tl + (1 - box.alpha) * max;
    const ratio = (Math.max(textL, max) + 0.05) / (Math.min(textL, max) + 0.05);
    return { key: box.key, bgLum: max, ratio };
  });
}

async function scrollToY(page: Page, y: number) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' as ScrollBehavior }), y);
  await page.waitForFunction((top) => Math.abs(window.scrollY - Math.min(top, document.documentElement.scrollHeight - window.innerHeight)) < 2, y);
  await frames(page, 2);
}

async function auditPage(
  page: Page,
  path: string,
  tier: Tier,
  samples: number[],
  opts: { css?: string; maxY?: number } = {},
): Promise<{ results: Map<string, Result>; measured: Set<string>; seen: Set<string> }> {
  await page.goto(withTier(path, tier), { waitUntil: 'load' });
  if (opts.css) {
    await page.evaluate((text) => {
      const st = document.createElement('style');
      st.textContent = text;
      document.head.append(st);
    }, opts.css);
  }
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-ready'));
  const mode = await waitForBackground(page);
  expect(mode).toBe(tier === 'lite' ? 'css' : 'webgl');
  if (mode === 'webgl') {
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.background__canvas')!).opacity === '1');
  }
  const vh = page.viewportSize()!.height;
  const height = Math.min(opts.maxY ?? Infinity, await page.evaluate(() => document.documentElement.scrollHeight));
  const results = new Map<string, Result>();
  const measured = new Set<string>();
  const seen = new Set<string>();

  for (let y = 0; y === 0 || y < height - vh / 4; y += Math.round(vh / 2)) {
    await scrollToY(page, y);
    for (const delay of samples) {
      if (delay) await page.waitForTimeout(delay);
      const boxes = await page.evaluate(collectText);
      await injectStyle(page, HIDE_TEXT);
      await frames(page, 2);
      const shot = await page.screenshot({ animations: 'allow' });
      await removeInjectedStyles(page);
      const m = await page.evaluate(measure, { b64: shot.toString('base64'), boxes });
      boxes.forEach((box, i) => {
        seen.add(box.key);
        measured.add(box.key);
        const need = box.large ? 3 : 4.5;
        const prev = results.get(box.key);
        const r: Result = {
          key: box.key,
          text: box.text,
          where: box.where,
          ratio: m[i].ratio,
          need,
          bgLum: m[i].bgLum,
          size: box.size,
          color: `rgb(${box.rgb.join(', ')})`,
          alpha: box.alpha,
          at: `y=${y} +${delay}ms`,
        };
        if (!prev || r.ratio - r.need < prev.ratio - prev.need) results.set(box.key, r);
      });
    }
  }
  return { results, measured, seen };
}

function report(label: string, results: Map<string, Result>) {
  const all = [...results.values()];
  const failures = all.filter((r) => r.ratio < r.need).sort((a, b) => a.ratio / a.need - b.ratio / b.need);
  const worst = [...all].sort((a, b) => a.ratio / a.need - b.ratio / b.need).slice(0, 8);
  const fmt = (r: Result) =>
    `${r.ratio.toFixed(2)}:1 (needs ${r.need}) bg L=${r.bgLum.toFixed(4)} ${r.size}px ${r.color}${r.alpha < 1 ? ' alpha ' + r.alpha : ''} ${r.where} "${r.text}" at ${r.at}`;
  test.info().annotations.push({
    type: `contrast ${label}`,
    description: `${all.length} text runs; tightest:\n${worst.map(fmt).join('\n')}`,
  });
  return failures.slice(0, 25).map(fmt);
}

const cases: { path: string; vp: typeof DESKTOP; vpName: string; tier: Tier; samples: number[] }[] = [];
for (const [vpName, vp] of [['desktop', DESKTOP], ['mobile', MOBILE]] as const) {
  for (const tier of ['full', 'lite'] as Tier[]) cases.push({ path: '/', vp, vpName, tier, samples: [0, 1300] });
  cases.push({ path: '/projects/wxp-beacon/', vp, vpName, tier: 'full', samples: [0, 900] });
  cases.push({ path: '/resume/', vp, vpName, tier: 'full', samples: [0] });
  cases.push({ path: '/404.html', vp, vpName, tier: 'full', samples: [0, 900] });
}

for (const c of cases) {
  test(`contrast ${c.path} ${c.vpName} tier ${c.tier}: text vs the brightest background pixel under it`, async ({ browser }) => {
    test.setTimeout(300_000);
    const context = await browser.newContext({ viewport: c.vp, hasTouch: c.vp === MOBILE, deviceScaleFactor: 1 });
    await skipLoader(context);
    const page = await context.newPage();
    const { results } = await auditPage(page, c.path, c.tier, c.samples);
    const failures = report(`${c.path} ${c.vpName} ${c.tier}`, results);
    expect(results.size, 'text runs measured').toBeGreaterThan(5);
    expect(failures, `text below its WCAG contrast minimum (worst first)`).toEqual([]);
    await context.close();
  });
}

test('self-check: the audit flags small text placed in the glow (columns 10-12)', async ({ browser }) => {
  // Re-creates the pre-integration hero: numeral and stone caption in columns 10-12.
  const context = await browser.newContext({ viewport: DESKTOP, deviceScaleFactor: 1 });
  await skipLoader(context);
  const page = await context.newPage();
  const { results } = await auditPage(page, '/', 'full', [0], {
    css: '@layer pages { .hero__figure { grid-column: 9 / -1 !important; justify-content: flex-end; } }',
    maxY: 1,
  });
  const caption = [...results.values()].find((r) => r.where.includes('hero__figure-label'));
  expect(caption, 'the caption was measured').toBeTruthy();
  expect(caption!.ratio, 'caption contrast over the glow').toBeLessThan(caption!.need);
  await context.close();
});
