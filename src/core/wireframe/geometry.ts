/**
 * core/wireframe geometry: original 3D wireframe shapes, projected to SVG
 * path strings. Pure math, shared by the build (the still frame rendered into
 * the HTML) and the browser (re-rendered as the page scrolls).
 *
 * Every shape is a list of polylines in 3D (unit-ish size). render() rotates
 * them (a fixed tilt plus a yaw), projects with a little perspective, and
 * sorts each segment into a depth bucket so the far side of the shape can be
 * drawn dimmer than the near side, like a lit wireframe.
 */

export const SHAPES = ['torus', 'globe'] as const;
export type Shape = (typeof SHAPES)[number];

/** SVG viewBox (matches the 16:10 cover slot). */
export const VIEW_W = 1600;
export const VIEW_H = 1000;

type Vec = [number, number, number];
interface Model {
  /** Main lines. */
  lines: Vec[][];
  /** Lines drawn in the accent colour (rust or teal). */
  accent: Vec[][];
  /** Rough radius of the shape, for scaling and depth bucketing. */
  radius: number;
  /** Tilt towards the viewer, radians (rotation about x). */
  tilt: number;
}

export interface Frame {
  back: string;
  mid: string;
  front: string;
  accentBack: string;
  accentFront: string;
}

const TAU = Math.PI * 2;

function circle(n: number, at: (a: number) => Vec): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i <= n; i++) out.push(at((i / n) * TAU));
  return out;
}

/** A ring torus seen from above: tube circles plus parallels. */
function torus(): Model {
  const R = 1;
  const r = 0.58;
  const p = (u: number, v: number): Vec => [(R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)];
  const lines: Vec[][] = [];
  const accent: Vec[][] = [];
  const tubes = 30;
  const parallels = 14;
  for (let i = 0; i < tubes; i++) {
    const u = (i / tubes) * TAU;
    lines.push(circle(36, (v) => p(u, v)));
  }
  for (let j = 0; j < parallels; j++) {
    const v = (j / parallels) * TAU;
    (j === 0 ? accent : lines).push(circle(72, (u) => p(u, v)));
  }
  return { lines, accent, radius: R + r, tilt: 0.62 };
}

/** A globe with two tilted orbits: a beacon sending signal out. */
function globe(): Model {
  const lines: Vec[][] = [];
  const accent: Vec[][] = [];
  const meridians = 14;
  for (let i = 0; i < meridians; i++) {
    const lon = (i / meridians) * Math.PI;
    lines.push(circle(64, (a) => [Math.cos(a) * Math.cos(lon), Math.sin(a), Math.cos(a) * Math.sin(lon)]));
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const phi = (lat * Math.PI) / 180;
    const rr = Math.cos(phi);
    const y = Math.sin(phi);
    lines.push(circle(64, (a) => [rr * Math.cos(a), y, rr * Math.sin(a)]));
  }
  // Two orbits, tilted against each other.
  const orbit = (radius: number, tiltX: number, tiltZ: number): Vec[] =>
    circle(96, (a) => {
      let x = radius * Math.cos(a);
      let y = 0;
      let z = radius * Math.sin(a);
      // about x
      [y, z] = [y * Math.cos(tiltX) - z * Math.sin(tiltX), y * Math.sin(tiltX) + z * Math.cos(tiltX)];
      // about z
      [x, y] = [x * Math.cos(tiltZ) - y * Math.sin(tiltZ), x * Math.sin(tiltZ) + y * Math.cos(tiltZ)];
      return [x, y, z];
    });
  accent.push(orbit(1.42, 0.35, 0.42));
  lines.push(orbit(1.68, -0.5, -0.3));
  return { lines, accent, radius: 1.7, tilt: 0.38 };
}

const MODELS: Record<Shape, () => Model> = { torus, globe };
const cache = new Map<Shape, Model>();

function model(shape: Shape): Model {
  let m = cache.get(shape);
  if (!m) {
    m = MODELS[shape]();
    cache.set(shape, m);
  }
  return m;
}

/**
 * Renders one frame. `yaw` is the rotation about the vertical axis in
 * radians (the scroll position drives it in the browser).
 */
export function render(shape: Shape, yaw: number): Frame {
  const m = model(shape);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const ct = Math.cos(m.tilt);
  const st = Math.sin(m.tilt);
  const D = m.radius * 3.4; // camera distance: mild perspective
  const scale = (VIEW_H * 0.43) / m.radius;
  const cx = VIEW_W / 2;
  const cyv = VIEW_H / 2;

  const project = (v: Vec): [number, number, number] => {
    // yaw about y, then tilt about x (towards the viewer)
    const x1 = v[0] * cy + v[2] * sy;
    const z1 = -v[0] * sy + v[2] * cy;
    const y2 = v[1] * ct - z1 * st;
    const z2 = v[1] * st + z1 * ct;
    const k = D / (D - z2);
    return [Math.round(cx + x1 * k * scale), Math.round(cyv - y2 * k * scale), z2];
  };

  const bucket = (z: number, splits: number[]): number => {
    const t = (z / m.radius + 1) / 2;
    let b = 0;
    while (b < splits.length && t >= splits[b]) b++;
    return b;
  };

  const draw = (polys: Vec[][], splits: number[]): string[] => {
    const out = splits.map(() => '').concat('');
    for (const poly of polys) {
      let prev = project(poly[0]);
      let open = -1; // bucket of the path currently being extended
      for (let i = 1; i < poly.length; i++) {
        const cur = project(poly[i]);
        const b = bucket((prev[2] + cur[2]) / 2, splits);
        if (b !== open) {
          out[b] += `M${prev[0]} ${prev[1]}`;
          open = b;
        }
        out[b] += `L${cur[0]} ${cur[1]}`;
        prev = cur;
      }
    }
    return out;
  };

  const [back, mid, front] = draw(m.lines, [0.4, 0.62]);
  const [accentBack, accentFront] = draw(m.accent, [0.5]);
  return { back, mid, front, accentBack, accentFront };
}
