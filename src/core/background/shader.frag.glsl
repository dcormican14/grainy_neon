#version 300 es
// core/background: grainy neon glow field (full-screen fragment shader).
//
// Pipeline: fBm (4 octaves) -> domain warp -> two edge hot spots (warm and
// cool) masked out of the reading column -> soft union + soft knee ->
// continuous colour ramp in OKLab (ink -> plum -> rust/ember or
// teal/aqua) -> per-pixel grain added after colour.
//
// Palette colours arrive as OKLab uniforms read from tokens.css at init, so no
// colour is hard-coded here. Shapes and palette are original.
//
// IMPORTANT: `#version 300 es` must stay the very first characters of this file.
precision highp float;

uniform vec2 uRes;       // drawing-buffer size in px
uniform float uTime;     // ambient seconds (frozen while paused)
uniform float uScroll;   // page progress 0-1 (eased)
uniform float uVelocity; // 0-1 normalised scroll speed (eased)
uniform float uSection;  // colorway 0-3 (eased float)
uniform float uGrain;    // base grain amplitude (sRGB units)
uniform vec2 uQuiet;     // reading column [start, end] in buffer px along x

uniform vec3 uInk;   // --ink
uniform vec3 uPlum;  // --plum-shadow
uniform vec3 uRust;  // --rust
uniform vec3 uEmber; // --ember
uniform vec3 uTeal;  // --teal
uniform vec3 uAqua;  // --aqua

out vec4 outColor;

// Colorway table. y is measured from the BOTTOM of the viewport (0-1).
// WARM / COOL: (centre y, radius in viewport heights, amplitude, unused)
// MISC: (left strip amplitude, left strip coolness 0-1, overall gain, plum haze)
//
// The four colorways are balanced to light about the same area of the glow
// region, so moving between sections shifts the hue and where the light sits
// without the blob visibly growing or shrinking. The warm spot stays above
// the cool one in every colorway, so the blend between two colorways never
// has the spots cross over (which would shrink the union mid-transition).
// If you retune these, re-measure the lit area per colorway (README, "Tuning").
const vec4 WARM[4] = vec4[4](
  vec4(0.62, 0.58, 0.92, 0.0), // 0 warm: big rust/ember hot spot, upper right
  vec4(0.90, 0.44, 0.58, 0.0), // 1 cool: warm accent near the top
  vec4(0.78, 0.46, 0.86, 0.0), // 2 mixed: warm top right
  vec4(0.72, 0.48, 0.86, 0.0)  // 3 contact: softer, but the same size
);
const vec4 COOL[4] = vec4[4](
  vec4(0.12, 0.48, 0.68, 0.0),
  vec4(0.44, 0.60, 0.96, 0.0),
  vec4(0.20, 0.46, 0.84, 0.0),
  vec4(0.24, 0.52, 0.86, 0.0)
);
const vec4 MISC[4] = vec4[4](
  vec4(0.34, 0.00, 1.00, 0.20),
  vec4(0.34, 1.00, 1.00, 0.20),
  vec4(0.34, 0.55, 1.00, 0.20),
  vec4(0.30, 0.50, 0.94, 0.16)
);

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

const mat2 ROT = mat2(0.8, -0.6, 0.6, 0.8);

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = ROT * p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v; // ~0.0-0.94, mean ~0.47
}

float spot(vec2 p, vec2 c, float r) {
  vec2 d = (p - c) / vec2(r, r * 0.78); // slightly flattened: localised vertically
  return exp(-dot(d, d));
}

// Smooth four-stop ramp. Each stop's weight is a wide, overlapping bump, so
// the colour has no kinks at the stops (a piecewise-linear ramp shows faint
// lines there).
vec3 ramp(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
  t = clamp(t, 0.0, 1.0);
  vec4 k = vec4(0.0, 0.3, 0.66, 1.0);
  vec4 w = max(vec4(0.0), 1.0 - abs(t - k) / vec4(0.36, 0.38, 0.38, 0.36));
  w = w * w * (3.0 - 2.0 * w);
  return (a * w.x + b * w.y + c * w.z + d * w.w) / max(dot(w, vec4(1.0)), 1e-4);
}

vec3 oklabToLinear(vec3 c) {
  float l_ = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m_ = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s_ = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;
  return vec3(
     4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 linearToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float W = uRes.x;
  float H = uRes.y;
  vec2 p = frag / H;         // aspect-correct, in viewport heights
  float A = W / H;
  float t = uTime * 0.012;   // very slow ambient drift
  float v = uVelocity;

  // Blend the colorway parameters (uSection is an eased float).
  vec4 wP = vec4(0.0);
  vec4 cP = vec4(0.0);
  vec4 mP = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    float w = max(0.0, 1.0 - abs(uSection - float(i)));
    wP += w * WARM[i];
    cP += w * COOL[i];
    mP += w * MISC[i];
  }

  // fBm + domain warping: a liquid field that drifts with time and scroll.
  // The scroll offset is subtracted, so as the page scrolls down the field
  // travels UP the screen, the same way as the content, only slower: it reads
  // as scrolling past the light (parallax), not the light chasing you.
  vec2 np = p * 1.35 - vec2(0.0, uScroll * 1.6);
  vec2 q = vec2(
    fbm(np + vec2(0.0, t)),
    fbm(np + vec2(5.2, 1.3) - vec2(t * 0.8, 0.0))
  );
  // Warp strength is constant along the page (it used to grow with progress,
  // which made the glow spread wider towards the end), with only a small
  // lift from scroll speed so the shape doesn't visibly morph mid-scroll.
  float warp = 0.82 + 0.15 * v;
  // Mostly vertical: the hot spots sit at the right edge, so a sideways warp
  // pushes them in and out of the screen and the visible glow swells and
  // shrinks as the field drifts. Vertical warp keeps the liquid flow.
  vec2 pw = p + (q - 0.47) * warp * vec2(0.3, 1.0);
  float n = fbm(np * 1.7 + 2.2 * q + vec2(8.3, 2.8) + t * 0.5);

  // Quiet zone. The masks are built from the UNWARPED x and are exactly 0
  // between uQuiet.x and uQuiet.y, so the reading column never gets heat.
  // The noise wiggle only ever pushes the boundary outwards.
  // On desktop uQuiet.y is the start of grid column 10 (column 9 + one gutter,
  // see background.ts). "wide" is 1 on desktop and 0 when the right page
  // margin is all there is (phones).
  float rightW = max(W - uQuiet.y, 1.0);
  float wide = smoothstep(0.07, 0.22, rightW / W);
  // Desktop: the mask reaches full strength most of the way across columns
  // 10-12, so the glow fills the region instead of hugging the edge.
  float rampW = rightW * mix(1.0, 0.85, wide);
  // The edge wobble comes from a finer noise than n. Over the height of the
  // screen it averages out, so as the field drifts with scroll the edge
  // ripples but the glow as a whole keeps its width. (Driving it from n, whose
  // large-scale average wanders, made the whole blob grow and shrink.)
  // On desktop most of the offset is a fixed base and only a narrow band
  // ripples, so the average edge position (the glow's width) holds steady.
  float nd = noise(np * 4.0 + 1.5 * q + vec2(4.1, 7.7));
  float wig = mix(0.04 + 0.3 * nd, 0.18 + 0.22 * nd, wide);
  float xr = clamp((frag.x - uQuiet.y) / rampW - wig, 0.0, 1.0);
  float mR = xr * xr * (3.0 - 2.0 * xr);
  float xl = clamp(1.0 - frag.x / max(uQuiet.x, 1.0) - wig * 0.5, 0.0, 1.0);
  float mL = xl * xl * (3.0 - 2.0 * xl);
  mL *= mL;
  // Narrow margins (mobile) keep the edge glow dim.
  float edgeGain = mix(0.85, 1.0, wide);

  // Hot spots sit just past the right edge; they breathe over ~3 minutes and
  // slide a little with page progress.
  float drift = sin(uTime * 0.035) * 0.05;
  float yShift = (uScroll - 0.5) * 0.12;
  // Desktop: centres move just inside the edge and the spots grow taller,
  // so the light reaches the top-right and bottom-right corners.
  float cx = A + mix(0.1, -0.04, wide);
  float rk = mix(1.0, 1.12, wide);
  vec2 cW = vec2(cx, wP.x + drift + yShift);
  vec2 cC = vec2(cx, cP.x - drift * 0.8 + yShift * 0.6);
  float hW = wP.z * spot(pw, cW, max(wP.y * rk, 0.05)) * mR;
  float hC = cP.z * spot(pw, cC, max(cP.y * rk, 0.05)) * mR;
  float hL = mP.x * mL * (0.15 + 1.4 * smoothstep(0.25, 0.9, n)); // soft light leaks
  // Terrain: the warped fBm height field. Multiplying the hot-spot envelope by
  // it gives the glow a liquid, uneven edge instead of the (straight)
  // quiet-zone mask.
  // A wide, gentle curve so the terrain only shades the glow; a steep one
  // breaks it into separate patches. Its weight on the heat is kept small, so
  // the drifting field changes the texture of the light, not its size.
  float terrain = smoothstep(0.05, 0.95, n);
  // A terrain-shaped floor over the whole glow region (desktop). It fills the
  // space between and around the two hot spots so they read as one continuous
  // mass of light rather than two separate blobs over black.
  float fill = wide * mR * (0.13 + 0.08 * terrain);
  // Soft union of the two spots: their sum plus a share of the overlap, so
  // the gap between them is lifted instead of dipping towards black.
  float spots = hW + hC + 0.6 * sqrt(hW * hC);
  float heat = (spots * mix(0.86 + 0.2 * terrain, 0.72 + 0.2 * terrain, wide) + hL + fill) * edgeGain;
  // Soft knee instead of a hard clip, so the core keeps a gradient rather
  // than flattening into one solid colour.
  heat = 1.0 - exp(-2.2 * max(heat * mP.z, 0.0));
  // Warm/cool mix: widened towards 0.5 so the hues blend over a long distance
  // instead of switching over at a line.
  float coolRaw = clamp((hC + hL * mP.y) / (hW + hC + hL + 1e-4), 0.0, 1.0);
  float cool = smoothstep(-0.25, 1.25, coolRaw);

  // Continuous heat: no quantisation into bands and no contour lines, so the
  // colours fade into each other. A gentle ease-in keeps the dark edge long.
  float h = heat * heat * (1.6 - 0.6 * heat);

  // Colour ramp in OKLab: ink (with a faint plum haze) -> plum -> rust -> ember
  // on the warm side, plum -> teal -> aqua on the cool side.
  float haze = mP.w * smoothstep(0.35, 0.75, n);
  vec3 base = mix(uInk, uPlum, haze);
  vec3 warmC = ramp(h, base, uPlum, uRust, uEmber);
  vec3 coolC = ramp(h, base, uPlum, uTeal, uAqua);
  vec3 lab = mix(warmC, coolC, cool);
  // Where warm meets cool, the straight mix of two complements passes through
  // grey. Swing the hue through plum's violet instead, at the blend's own
  // lightness and the two sides' average chroma, so the colours flow into
  // each other with no dark seam and no muddy band.
  // (Gated by heat: where both spots are ~0 the warm/cool ratio is meaningless.)
  float bridge = 4.0 * cool * (1.0 - cool) * smoothstep(0.12, 0.4, h);
  float chroma = mix(length(warmC.yz), length(coolC.yz), cool);
  vec2 violet = normalize(uPlum.yz + vec2(1e-5)) * chroma;
  lab.yz = mix(lab.yz, violet, bridge * 0.7);
  vec3 rgb = linearToSrgb(oklabToLinear(lab));

  // Grain after colour: monochrome, triangular distribution.
  //
  // Between "TV static" (a new pattern every frame) and "a film laid over a
  // picture" (one pattern sliding rigidly): the grain travels with the field
  // AND slowly evolves as you scroll, so it reads as texture inside the light.
  // - Travel: the field is sampled at np = p * 1.35 - (0, uScroll * 1.6), so
  //   it moves up (1.6 / 1.35) viewport heights over the page; the grain is
  //   offset by exactly that (snapped to whole buffer pixels so the hash
  //   doesn't shimmer).
  // - Boil: GRAIN_BOIL new patterns over the whole page, each cross-faded into
  //   the next (variance-normalised, so the grain never dims mid-blend). It is
  //   driven by scroll distance, so it is still at rest, gentle at reading
  //   speed and livelier on a fast flick, and it eases out with the scroll.
  // - Placement: grain lives mostly in the light. Over the dark field it is
  //   faint, so the reading column doesn't look like it sits behind a screen
  //   (and stays well inside its contrast budget).
  const float GRAIN_BOIL = 48.0;
  vec2 gp = floor(frag - vec2(0.0, uScroll * (1.6 / 1.35) * H));
  float phase = uScroll * GRAIN_BOIL;
  float k = floor(phase);
  float f = smoothstep(0.0, 1.0, phase - k);
  vec2 sA = vec2(mod(k, 64.0) * 127.1, mod(k, 64.0) * 311.7);
  vec2 sB = vec2(mod(k + 1.0, 64.0) * 127.1, mod(k + 1.0, 64.0) * 311.7);
  float gA = hash12(gp + sA) + hash12(gp.yx * 1.37 + sA.yx + 17.0) - 1.0;
  float gB = hash12(gp + sB) + hash12(gp.yx * 1.37 + sB.yx + 17.0) - 1.0;
  float g = (gA * (1.0 - f) + gB * f) / sqrt((1.0 - f) * (1.0 - f) + f * f);
  float amt = uGrain * (0.1 + 0.9 * smoothstep(0.0, 0.6, h));
  rgb += g * amt * 0.5;

  outColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);
}
