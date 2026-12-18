/**
 * core/background: drives the fixed grainy neon background.
 *
 * - lite tier: CSS colorway cross-fades only (sets data-colorway on the wrapper).
 * - full tier: WebGL2 shader (shader.frag.glsl), initialised after first paint.
 * - static tier: one frozen WebGL2 frame if WebGL2 exists, else the CSS layer.
 *
 * Inputs (document CustomEvents only): site:scroll {progress, velocity},
 * site:section-change {colorway}.
 * Outputs: site:background-ready {mode} (once), site:background-state
 * {paused, mode} (at start and on every mode change), and
 * <html data-background="webgl|css">.
 *
 * Motion is scroll-only: the background is at rest (paused) unless the visitor
 * is scrolling. The ambient drift advances only while scroll events arrive,
 * and the loop sleeps once the eased values settle. With no motion that
 * starts on its own, there is no pause control to offer (WCAG 2.2.2).
 */
import { getTier } from '../capabilities';

type ReadyMode = 'webgl' | 'css';
type StateMode = 'webgl' | 'css' | 'frozen';

const DPR_CAP = 1.5;
const RENDER_SCALE = 0.75;
/** Scroll speed (px/s) that maps to uVelocity = 1. */
const VELOCITY_FULL = 2600;
/** Base grain amplitude in sRGB units (the shader scales it per pixel). */
const GRAIN = 0.11;
/** Height-only resizes up to this fraction are ignored (toolbar collapse). */
const HEIGHT_TOLERANCE = 0.25;
/** A site:scroll older than this means scrolling has stopped. */
const SCROLL_IDLE_MS = 160;

const PALETTE = [
  ['uInk', '--ink'],
  ['uPlum', '--plum-shadow'],
  ['uRust', '--rust'],
  ['uEmber', '--ember'],
  ['uTeal', '--teal'],
  ['uAqua', '--aqua'],
] as const;

const UNIFORMS = [
  'uRes',
  'uTime',
  'uScroll',
  'uVelocity',
  'uSection',
  'uGrain',
  'uQuiet',
  ...PALETTE.map(([u]) => u),
] as const;
type UniformName = (typeof UNIFORMS)[number];

const VERT_SOURCE = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const devWarn = (...args: unknown[]) => {
  if (import.meta.env.DEV) console.warn('[background]', ...args);
};

/* ------------------------------------------------------------------------ */
/* Colour helpers: any CSS colour -> sRGB bytes -> OKLab                     */
/* ------------------------------------------------------------------------ */

let colorCtx: CanvasRenderingContext2D | null | undefined;

function cssColorToRgb(value: string): [number, number, number] | null {
  const v = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.replace(/./g, (c) => c + c);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  }
  // Anything else (rgb(), oklch(), named): let a 2D canvas resolve it.
  if (colorCtx === undefined) {
    colorCtx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  }
  if (!colorCtx || !v) return null;
  colorCtx.clearRect(0, 0, 1, 1);
  colorCtx.fillStyle = '#000';
  colorCtx.fillStyle = v;
  colorCtx.fillRect(0, 0, 1, 1);
  const d = colorCtx.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

function srgbByteToLinear(c: number): number {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

function rgbToOklab([r8, g8, b8]: [number, number, number]): [number, number, number] {
  const r = srgbByteToLinear(r8);
  const g = srgbByteToLinear(g8);
  const b = srgbByteToLinear(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/* ------------------------------------------------------------------------ */
/* Events                                                                    */
/* ------------------------------------------------------------------------ */

function emit(name: string, detail: unknown) {
  document.dispatchEvent(new CustomEvent(name, { detail }));
}

function afterFirstPaint(cb: () => void) {
  requestAnimationFrame(() => {
    setTimeout(() => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(cb, { timeout: 1200 });
      else setTimeout(cb, 120);
    }, 0);
  });
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/* ------------------------------------------------------------------------ */
/* Main                                                                      */
/* ------------------------------------------------------------------------ */

function start(wrapper: HTMLElement) {
  const html = document.documentElement;
  const tier = getTier();
  const frozen = tier === 'static';

  // Inputs (defaults until the first event: colorway 0, progress 0).
  let sectionTarget = 0;
  let progressTarget = 0;
  let velocityTarget = 0;
  let lastScrollAt = -Infinity;

  // Eased uniform values.
  let section = 0;
  let progress = 0;
  let velocity = 0;
  let time = 0;

  let mode: StateMode = 'css';
  let readySent = false;
  let lastState = '';
  let gfx: Awaited<ReturnType<typeof createRenderer>> = null;

  const sendState = () => {
    // Always paused: the background only moves while the visitor scrolls.
    const detail = { paused: true, mode };
    const key = JSON.stringify(detail);
    if (key === lastState) return;
    lastState = key;
    emit('site:background-state', detail);
  };

  const setMode = (next: StateMode) => {
    mode = next;
    const ready: ReadyMode = next === 'css' ? 'css' : 'webgl';
    html.dataset.background = ready;
    wrapper.dataset.mode = ready;
    if (!readySent) {
      readySent = true;
      emit('site:background-ready', { mode: ready });
    }
    sendState();
  };

  // Listeners first, so no event is missed while WebGL is still loading.
  document.addEventListener('site:section-change', (e) => {
    const c = Number((e as CustomEvent<{ colorway?: number }>).detail?.colorway);
    if (!Number.isFinite(c) || frozen) return;
    sectionTarget = Math.min(3, Math.max(0, Math.round(c)));
    wrapper.dataset.colorway = String(sectionTarget);
    gfx?.wake();
  });

  document.addEventListener('site:scroll', (e) => {
    const d = (e as CustomEvent<{ progress?: number; velocity?: number }>).detail ?? {};
    if (frozen) return;
    if (Number.isFinite(d.progress)) progressTarget = clamp01(d.progress as number);
    if (Number.isFinite(d.velocity)) velocityTarget = clamp01(Math.abs(d.velocity as number) / VELOCITY_FULL);
    lastScrollAt = performance.now();
    gfx?.wake();
  });

  // Initial state: the CSS layer is what is showing right now.
  sendState();

  if (tier === 'lite') {
    setMode('css');
    return;
  }

  // The shader source is its own chunk, fetched only here (never in lite).
  afterFirstPaint(() => {
    import('./shader.frag.glsl?raw')
      .then(async ({ default: frag }) => {
        gfx = await createRenderer(frag);
        if (!gfx) setMode('css');
      })
      .catch((err) => {
        devWarn('shader load failed:', err);
        setMode('css');
      });
  });

  /* ---------------------------------------------------------------------- */

  async function createRenderer(fragSource: string) {
    const canvas = document.createElement('canvas');
    canvas.className = 'background__canvas';
    canvas.setAttribute('aria-hidden', 'true');

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    });
    if (!gl) return null;

    // Palette from tokens.css (so the shader never hard-codes a colour).
    const rootStyle = getComputedStyle(html);
    const palette = PALETTE.map(([u, token]) => {
      const rgb = cssColorToRgb(rootStyle.getPropertyValue(token));
      return rgb ? ([u, rgbToOklab(rgb)] as const) : null;
    });
    if (palette.some((p) => p === null)) {
      devWarn('could not read palette tokens; using the CSS background');
      return null;
    }

    let program: WebGLProgram | null = null;
    let loc: Partial<Record<UniformName, WebGLUniformLocation | null>> = {};

    // Compiling and linking can take 100+ ms on some drivers (ANGLE on
    // Direct3D in particular). Querying COMPILE_STATUS / LINK_STATUS right
    // away blocks the main thread until the driver is done, which showed up as
    // a ~700 ms long task in Lighthouse's throttled mobile run. With
    // KHR_parallel_shader_compile the driver works in the background and we
    // poll COMPLETION_STATUS_KHR (non-blocking) before asking for the status.
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    const whenLinked = (prog: WebGLProgram) =>
      new Promise<void>((resolve) => {
        if (!parallel) {
          resolve();
          return;
        }
        const t0 = performance.now();
        const poll = () => {
          if (
            gl.isContextLost() ||
            gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR) ||
            performance.now() - t0 > 5000
          ) {
            resolve();
          } else {
            setTimeout(poll, 16);
          }
        };
        poll();
      });

    const setup = async (): Promise<boolean> => {
      const vs = gl.createShader(gl.VERTEX_SHADER);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      const prog = gl.createProgram();
      if (!vs || !fs || !prog) return false;
      gl.shaderSource(vs, VERT_SOURCE);
      gl.compileShader(vs);
      gl.shaderSource(fs, fragSource.trim());
      gl.compileShader(fs);
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      await whenLinked(prog);
      if (gl.isContextLost()) return false;
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        devWarn(
          'shader compile/link failed:',
          gl.getShaderInfoLog(vs),
          gl.getShaderInfoLog(fs),
          gl.getProgramInfoLog(prog),
        );
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        gl.deleteProgram(prog);
        return false;
      }
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      program = prog;
      gl.useProgram(prog);
      loc = {};
      for (const name of UNIFORMS) loc[name] = gl.getUniformLocation(prog, name);
      for (const p of palette) {
        if (p) gl.uniform3f(loc[p[0]] ?? null, p[1][0], p[1][1], p[1][2]);
      }
      gl.uniform1f(loc.uGrain ?? null, GRAIN);
      gl.bindVertexArray(gl.createVertexArray());
      return true;
    };

    if (!(await setup())) return null;

    wrapper.append(canvas);

    let raf = 0;
    let lastTick = 0;
    let lost = false;
    let shown = false;
    let cssW = 0;
    let cssH = 0;
    const quiet = { start: 0, end: 0 };

    const readQuiet = () => {
      const probes = wrapper.querySelectorAll<HTMLElement>(
        '.background__probe-meta, .background__probe-body',
      );
      let a = Infinity;
      let b = -Infinity;
      probes.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width > 0) {
          a = Math.min(a, r.left);
          b = Math.max(b, r.right);
        }
      });
      // Fallback if the probe is missing: a generous desktop-like column.
      if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) {
        a = cssW * 0.065;
        b = cssW * 0.74;
      }
      // Desktop: the glow starts one gutter past the end of column 9 (the start
      // of column 10), so the reading column's last gutter stays dark as well.
      // Mobile keeps the page margins as a thin edge light.
      if (window.matchMedia('(min-width: 768px)').matches) {
        const probe = wrapper.querySelector<HTMLElement>('.background__probe');
        const gap = probe ? parseFloat(getComputedStyle(probe).columnGap) : 0;
        if (Number.isFinite(gap) && gap > 0 && b + gap < cssW) b += gap;
      }
      quiet.start = a;
      quiet.end = b;
    };

    const resize = (w: number, h: number, force = false) => {
      if (w <= 0 || h <= 0) return;
      if (!force && cssW && w === cssW && Math.abs(h - cssH) <= cssH * HEIGHT_TOLERANCE) return;
      cssW = w;
      cssH = h;
      const scale = Math.min(window.devicePixelRatio || 1, DPR_CAP) * RENDER_SCALE;
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      readQuiet();
      if (shown && !lost) draw(); // resizing clears the buffer
    };

    const draw = () => {
      if (lost || !program) return;
      const k = canvas.width / (cssW || 1);
      gl.uniform2f(loc.uRes ?? null, canvas.width, canvas.height);
      gl.uniform1f(loc.uTime ?? null, time);
      gl.uniform1f(loc.uScroll ?? null, progress);
      gl.uniform1f(loc.uVelocity ?? null, velocity);
      gl.uniform1f(loc.uSection ?? null, section);
      gl.uniform2f(loc.uQuiet ?? null, quiet.start * k, quiet.end * k);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const canRun = () => !lost && !frozen && document.visibilityState === 'visible';

    const tick = (now: number) => {
      raf = 0;
      const dt = lastTick ? Math.min((now - lastTick) / 1000, 0.1) : 0;
      lastTick = now;

      const scrolling = now - lastScrollAt < SCROLL_IDLE_MS;
      // Scroll-only motion: the ambient drift advances only while scrolling.
      if (scrolling) time += dt;

      const ease = (cur: number, target: number, tau: number) =>
        cur + (target - cur) * (1 - Math.exp(-dt / tau));

      // Slow enough that a section change glides rather than snaps.
      section = ease(section, sectionTarget, 0.9);
      if (Math.abs(section - sectionTarget) < 0.002) section = sectionTarget;
      progress = ease(progress, progressTarget, 0.25);
      if (Math.abs(progress - progressTarget) < 0.0005) progress = progressTarget;
      const vTarget = scrolling ? velocityTarget : 0;
      velocity = ease(velocity, vTarget, vTarget > velocity ? 0.12 : 0.7);
      if (velocity < 0.002 && vTarget === 0) velocity = 0;

      const easing = section !== sectionTarget || progress !== progressTarget || velocity > 0;
      const active = scrolling || easing;

      if (active) draw();
      if (active) schedule();
      else lastTick = 0; // the loop sleeps until the next event
    };

    const schedule = () => {
      if (!raf && canRun()) raf = requestAnimationFrame(tick);
    };

    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      lastTick = 0;
    };

    const reveal = () => {
      // Let the first frame reach the screen before fading the canvas in.
      requestAnimationFrame(() => {
        canvas.classList.add('is-visible');
        shown = true;
        setMode(frozen ? 'frozen' : 'webgl');
      });
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') schedule();
      else stop();
    });

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      lost = true;
      stop();
      program = null;
      canvas.classList.remove('is-visible');
      shown = false;
      setMode('css');
    });

    canvas.addEventListener('webglcontextrestored', () => {
      lost = false;
      // program stays null (draw() is a no-op) until the async setup is done.
      void setup().then((ok) => {
        if (!ok || lost) return;
        resize(cssW, cssH, true);
        draw();
        reveal();
        schedule();
      });
    });

    const ro = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.contentRect;
      if (box) resize(Math.round(box.width), Math.round(box.height));
    });
    ro.observe(wrapper);

    // Start at the current section/progress (e.g. a reload mid-page) instead of
    // sweeping over from colorway 0. Static stays on colorway 0.
    section = sectionTarget;
    progress = progressTarget;

    // First frame (synchronously, so the fade-in never shows an empty buffer).
    const rect = wrapper.getBoundingClientRect();
    resize(Math.round(rect.width), Math.round(rect.height), true);
    draw();
    if (gl.isContextLost()) return null;
    reveal();
    schedule();

    const api = {
      wake: schedule,
      /** Dev only: time n synchronous frames (draw + 1px readback to flush the GPU). */
      bench(n = 60) {
        const px = new Uint8Array(4);
        const t0 = performance.now();
        for (let i = 0; i < n; i++) {
          draw();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        }
        return {
          msPerFrame: (performance.now() - t0) / n,
          buffer: [canvas.width, canvas.height],
        };
      },
      setTime(t: number) {
        time = t;
        draw();
      },
      setUniforms(u: { section?: number; progress?: number; velocity?: number }) {
        if (u.section !== undefined) section = sectionTarget = u.section;
        if (u.progress !== undefined) progress = progressTarget = u.progress;
        if (u.velocity !== undefined) velocity = u.velocity;
        draw();
      },
      state: () => ({
        tier,
        mode,
        running: raf !== 0,
        time,
        section,
        progress,
        velocity,
        quiet: { ...quiet },
        css: [cssW, cssH],
        buffer: [canvas.width, canvas.height],
      }),
      loseContext() {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      },
    };

    // Test hook: dev server, or a build made with PUBLIC_BG_DEBUG=1 (never the normal build).
    if (import.meta.env.DEV || import.meta.env.PUBLIC_BG_DEBUG) {
      Object.assign(window, { __gnBackground: api });
    }
    return api;
  }
}

/* ------------------------------------------------------------------------ */
/* Single instance                                                           */
/* ------------------------------------------------------------------------ */

const wrappers = document.querySelectorAll<HTMLElement>('[data-core="background"]');
const primary = wrappers[0];
if (primary && !primary.dataset.backgroundInit) {
  primary.dataset.backgroundInit = '1';
  // If Background was rendered twice (layout + page), keep only the first.
  wrappers.forEach((el, i) => {
    if (i > 0) el.remove();
  });
  start(primary);
}
