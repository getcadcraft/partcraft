/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-gusset.js — a stiffening gusset pressed across a sheet metal bend (0.16; DOM-free, no words): the numbers, the places along
 * the bend, the refusals as codes, and the two tools. sheet-mesh.js (sheetgusset) finds the bend and its walls and applies them.
 *
 * Seen along the bend's axis a bend is a corner: the two inner wall faces meet in K, rounded to the inside radius r. All the shapes
 * here are measured from K. A wall runs from K at distance a; its tangent line lies at a = r·tan(θ/2). m is the depth into the metal.
 *   add   the wedge inside the bend: the face runs from `reach` out on one wall to `reach` out on the other (h = reach·sin(θ/2) from
 *         K, along the bisector). Its height h(x) across the width is what makes the style: flat = a flat crest over the middle half,
 *         sloped down to the sides; round = a rounded (elliptic) crest.
 *   cut   the same face moved out by the thickness, so the wall keeps the thickness through the crest. Its width is narrowed by the
 *         factor that takes out as much metal as the wedge adds (pressed metal is moved, not made), which also leaves the sides closed.
 * Local frame of the tools: x along the bend (0 at the gusset's middle), U out from the edge the bend grows from, V to the side it
 * turns to (the section frame of sheet-mesh.js: the axis at (0, r), the inner face at radius r).
 */

export const GUSSET_STYLES = ['flat', 'round'];
export const GUSSET_MAX = 200;
export const ANGLE_MIN = 60, ANGLE_MAX = 120;   // degrees
/** Feature types whose bends take no gusset (their walls are not two flat walls meeting at one bend). */
export const NO_GUSSET_BENDS = ['sheethem', 'sheetjog'];
export const gussetDefaults = () => ({ bend: null, style: 'flat', width: 6, reach: 8, count: 1, from: 10, spacing: 'even', flip: false });

const finite = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export const bendRefOk = (b) => b === null || (typeof b === 'string' && /^[A-Za-z0-9_:-]{1,60}\.\d{1,4}$/.test(b));
/** True when the numbers of a gusset read from a file are in range. */
export function gussetNumbersOk(g) {
  return bendRefOk(g.bend) && GUSSET_STYLES.includes(g.style) && finite(g.width, 0.1, 1000) && finite(g.reach, 0.1, 1000)
    && Number.isInteger(g.count) && g.count >= 1 && g.count <= GUSSET_MAX && finite(g.from, 0, 1e5) && (g.spacing === 'even' || finite(g.spacing, 0.1, 1e5));
}

/** The middles of the gussets along a bend that runs from s0 to s1. */
export function gussetPlaces(g, s0, s1) {
  const n = g.count, L = s1 - s0;
  return Array.from({ length: n }, (_, i) => {
    if (g.spacing === 'even') return s0 + L * (i + 1) / (n + 1);
    const d = g.from + i * g.spacing;
    return g.flip ? s1 - d : s0 + d;
  });
}

/** Where the wall's tangent line lies, measured from the corner K. */
export const tangentAt = (r3, theta) => r3 * Math.tan(theta / 2);
/** The longest reach a flat wall of length len (from the bend) takes, leaving half a thickness of it flat. */
export const longestReach = (r3, theta, len, th) => tangentAt(r3, theta) + len - 0.5 * th;

/**
 * Why the gusset cannot be made, or null: { code, ... }. b = { r3, theta (radians), s0, s1, walls: [{ len, name }, …] | null }.
 * Codes: kind, angle, narrow, short, overlap, wide, long.
 */
export function gussetProblem(b, g, th) {
  if (!b.walls) return { code: 'kind' };
  const deg = b.theta * 180 / Math.PI;
  if (!(deg >= ANGLE_MIN - 1e-6 && deg <= ANGLE_MAX + 1e-6)) return { code: 'angle', angle: deg };
  if (g.width < 3 * th - 1e-9) return { code: 'narrow', min: 3 * th };
  const least = tangentAt(b.r3, b.theta) + th;
  if (g.reach < least - 1e-9) return { code: 'short', min: least };
  const at = gussetPlaces(g, b.s0, b.s1), sorted = [...at].sort((p, q) => p - q);
  for (let i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] < g.width + 1e-6) return { code: 'overlap', width: g.width, step: sorted[i] - sorted[i - 1] };
  if (sorted[0] - g.width / 2 < b.s0 + 0.5 * th - 1e-9 || sorted[sorted.length - 1] + g.width / 2 > b.s1 - 0.5 * th + 1e-9) return { code: 'wide', len: b.s1 - b.s0 };
  let worst = null;
  for (const w of b.walls) {
    const max = longestReach(b.r3, b.theta, w.len, th);
    if (g.reach > max + 1e-9 && (!worst || max < worst.max)) worst = { code: 'long', wall: w.name, max };
  }
  return worst;
}

/** The area between a line h from a corner (along the bisector) and that corner rounded to the radius R. */
function sectionArea(h, R, theta) {
  const half = theta / 2;
  if (h >= R * Math.tan(half) * Math.sin(half)) return h * h / Math.tan(half) - R * R * (Math.tan(half) - half);
  const p = R / Math.cos(half) - h;   // the axis to the line: a circular segment
  return p >= R ? 0 : R * R * Math.acos(p / R) - p * Math.sqrt(R * R - p * p);
}

/** The height of the crest above K at x (from the middle), for the style; edge = the height at the sides. */
function crest(style, H, edge, W, x) {
  const q = Math.min(1, Math.abs(x) / (W / 2));
  if (style === 'round') return edge + (H - edge) * Math.sqrt(Math.max(0, 1 - q * q));
  return q <= 0.5 ? H : H + (edge - H) * (q - 0.5) / 0.5;
}

/** The numbers both tools are made from: H, edge height, the cut's width factor. */
export function gussetShape(r3, theta, g, th) {
  const half = theta / 2, H = g.reach * Math.sin(half), edge = tangentAt(r3, theta) * Math.sin(half) + 1e-5 * th, W = g.width;
  let inside = 0, outside = 0;
  const N = 400, more = th / Math.cos(half) - th;
  for (let i = 0; i < N; i++) {
    const h = crest(g.style, H, edge, W, -W / 2 + W * (i + 0.5) / N);
    inside += sectionArea(h, r3, theta);
    outside += sectionArea(h + more, r3 + th, theta);
  }
  const c = Math.max(0.5, Math.min(1 - th / (2 * W), outside > 0 ? inside / outside : 1));
  return { H, edge, c, lp: g.reach - tangentAt(r3, theta), added: inside * W / N };
}

/** Sample places across the width: the corners of a flat style; closer at the steep sides of a round one. */
function across(style, W) {
  if (style === 'flat') return [-W / 2, -W / 4, W / 4, W / 2];
  const N = 16;
  return Array.from({ length: N + 1 }, (_, i) => -W / 2 * Math.cos(Math.PI * i / N));
}

/**
 * The two tools of one gusset in its local frame (x, U, V): { add, cut } manifolds of M (T keeps the temporaries), and `shape`.
 * r3 = the bend's drawn inside radius, theta its angle, nseg its facets.
 */
export function gussetTools(M, T, { r3, theta, nseg }, g, th) {
  const half = theta / 2, eps = 0.25 * th, W = g.width, shape = gussetShape(r3, theta, g, th);
  const sin = Math.sin(theta), cos = Math.cos(theta), tan = tangentAt(r3, theta);
  const onParent = (x, a, m) => [x, tan - a, -m];
  const onLeg = (x, a, m) => [x, tan + a * cos + m * sin, a * sin - m * cos];
  const arc = (x, R) => Array.from({ length: nseg + 1 }, (_, i) => { const q = theta * i / nseg; return [x, R * Math.sin(q), r3 - R * Math.cos(q)]; });
  const add = [], cut = [];
  for (const x of across(g.style, W)) {
    const h = crest(g.style, shape.H, shape.edge, W, x), a = h / Math.sin(half);
    add.push(onParent(x, a, 0), onParent(x, a, eps), onLeg(x, a, 0), onLeg(x, a, eps), ...arc(x, r3 + eps));
    // the face moved out by the thickness: its distance from K is h - th; carried on past the outer face
    const xc = x * shape.c, m = th + eps, ac = (h - th + m * Math.cos(half)) / Math.sin(half);
    cut.push(onParent(xc, ac, m), onLeg(xc, ac, m), ...arc(xc, r3 + th + eps));
  }
  return { add: T(M.Manifold.hull(add)), cut: T(M.Manifold.hull(cut)), shape };
}

/**
 * The gusset's outline and center line across the flat bend strip, as (s along the bend, d across the strip) pairs; the strip
 * is 0 … ba wide, the walls lie at d < 0 and d > ba.
 */
export function gussetFlatMarks(g, ba) {
  const half = g.width / 2, pts = across(g.style, g.width).map((x) => {
    const h = crest(g.style, g.H, g.edge, g.width, x), lp = g.lp - (g.H - h) / g.sinHalf;
    return [x, Math.max(0, lp)];
  });
  const outline = [...pts.map(([x, l]) => [g.s + x, ba + l]), ...[...pts].reverse().map(([x, l]) => [g.s + x, -l])];
  return { outline, line: [[g.s, -g.lp], [g.s, ba + g.lp]], box: [g.s - half, g.s + half, -g.lp, ba + g.lp] };
}
