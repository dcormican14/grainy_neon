export function detectTier(w) {
  var q = /[?&]tier=(static|lite|full)(?:&|$)/.exec(w.location.search);
  if (q) return q[1];
  try {
    if (w.matchMedia("(prefers-reduced-motion: reduce)").matches) return "static";
  } catch (e) {}
  try {
    var g = w.document.createElement("canvas").getContext("webgl2");
    if (!g) return "lite";
    var x = g.getExtension("WEBGL_lose_context");
    if (x) x.loseContext();
  } catch (e) {
    return "lite";
  }
  var n = w.navigator, m = n.deviceMemory, c = n.hardwareConcurrency;
  if ((typeof m === "number" && m > 0 && m <= 4) || (typeof c === "number" && c > 0 && c <= 4)) return "lite";
  return "full";
}
