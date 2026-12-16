/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tube-profile.js — the outlines of the Tube ready shape (0.15 MW.667; DOM-free): a round, square, hexagon or octagon outside, and
 * an inside of the same, of another profile, or none (a solid bar). One description of each outline, read by the mesh build
 * (shape-mesh.js), the Exact Solids build (krn-build.js), the volume and the wall check (shape.js) and the preview (shape-marks.js).
 *
 * A profile is centered on the shape's own origin. A flat-sided one is sized across its flats, with a flat facing -v (so a hexagon
 * has its flats at -v and +v); inside and outside are never turned against each other. A square's corners may be rounded; a square
 * inside a rounded square follows it at the same center (an even wall in the corner) until the radius is used up.
 *
 * Fields of the feature (all optional; a tube with none of them is the round tube of 0.14):
 *   outer 'round'|'square'|'hex'|'oct'          across (across the flats, when flat-sided; a round tube uses `diameter`)
 *   inner 'same'|'round'|'square'|'hex'|'oct'|'none'   same = `wall` all round; a named profile = `bore` across (or bore diameter)
 *   corner (the radius of a square outside's corners)
 */
export const TUBE_OUTERS = ['round', 'square', 'hex', 'oct'];
export const TUBE_INNERS = ['same', ...TUBE_OUTERS, 'none'];
/** The least wall (mm) a new size may leave. */
export const TUBE_LEAST_WALL = 0.4;

const SIDES = { square: 4, hex: 6, oct: 8 };
const TAU = 2 * Math.PI;

export const tubeOuter = (f) => f.outer || 'round';
export const tubeInner = (f) => f.inner || 'same';
/** A tube that the round tube's fields cannot describe. */
export const tubeProfiled = (f) => f.kind === 'tube' && (tubeOuter(f) !== 'round' || tubeInner(f) !== 'same');
/** The outside's size: the diameter of a round one, across the flats else. */
export const tubeOuterSize = (f) => (tubeOuter(f) === 'round' ? f.diameter : f.across);

/** { outer: { kind, size, corner }, inner: the same or null for a solid bar } */
export function tubeSpecs(f) {
  const kind = tubeOuter(f), size = tubeOuterSize(f), corner = kind === 'square' ? f.corner || 0 : 0;
  const outer = { kind, size, corner };
  const ik = tubeInner(f);
  if (ik === 'none') return { outer, inner: null };
  const inKind = ik === 'same' ? kind : ik;
  const inSize = ik === 'same' ? size - 2 * f.wall : f.bore;
  return { outer, inner: { kind: inKind, size: inSize, corner: inKind === 'square' ? Math.max(0, corner - (size - inSize) / 2) : 0 } };
}

const at = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const faceAngle = (n, k) => -Math.PI / 2 + TAU * k / n;
/** The corners of the polygon with apothem h. */
const corners = (n, h) => Array.from({ length: n }, (_, k) => at(h / Math.cos(Math.PI / n), faceAngle(n, k) + Math.PI / n));

/**
 * The outline counter-clockwise as sketch-style segments ({ type: 'line'|'arc'|'circle', … }), each with `id`: `tag` for a round
 * outline, `tag:s<k>` for flat side k, `tag:c<k>` for the rounded corner after it.
 */
export function tubeOutline({ kind, size, corner }, tag) {
  if (kind === 'round') return [{ type: 'circle', c: [0, 0], r: size / 2, id: tag }];
  const n = SIDES[kind], h = size / 2;
  if (!(corner > 0)) {
    const P = corners(n, h);
    return P.map((b, k) => ({ type: 'line', a: P[(k + n - 1) % n], b, id: `${tag}:s${k}` }));
  }
  const C = corners(n, h - corner);   // the centers of the corner arcs
  const off = (c, a) => [c[0] + corner * Math.cos(a), c[1] + corner * Math.sin(a)];
  const out = [];
  for (let k = 0; k < n; k++) {
    const a0 = faceAngle(n, k), a1 = faceAngle(n, k + 1);
    const p = off(C[(k + n - 1) % n], a0), q = off(C[k], a0);
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-9 * h) out.push({ type: 'line', a: p, b: q, id: `${tag}:s${k}` });
    out.push({ type: 'arc', c: C[k], r: corner, a: q, b: off(C[k], a1), mid: off(C[k], (a0 + a1) / 2), id: `${tag}:c${k}` });
  }
  // a corner radius of half the size leaves no flat: the arcs then meet end to start
  return out;
}

/** The points of an outline, `res` facets per turn on its round parts (counter-clockwise, no doubled point). */
export function tubePoints(segs, res) {
  const pts = [];
  const push = (p) => { const l = pts[pts.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > 1e-9) pts.push(p); };
  for (const s of segs) {
    if (s.type === 'line') { push(s.a); push(s.b); }
    else if (s.type === 'circle') for (let i = 0; i < res; i++) push([s.c[0] + s.r * Math.cos(TAU * i / res), s.c[1] + s.r * Math.sin(TAU * i / res)]);
    else {
      const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
      let turn = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]) - a0;
      turn -= TAU * Math.floor(turn / TAU);
      const q = Math.max(2, Math.ceil(res * turn / TAU - 1e-9));
      push(s.a);
      for (let i = 1; i < q; i++) push([s.c[0] + s.r * Math.cos(a0 + turn * i / q), s.c[1] + s.r * Math.sin(a0 + turn * i / q)]);
      push(s.b);
    }
  }
  const [a, z] = [pts[0], pts[pts.length - 1]];
  if (pts.length > 1 && Math.hypot(a[0] - z[0], a[1] - z[1]) <= 1e-9) pts.pop();
  return pts;
}

/** A convex profile as core points swept by a disc of radius r (a circle: one point; a sharp polygon: r = 0). */
function core({ kind, size, corner }) {
  if (kind === 'round') return { pts: [[0, 0]], r: size / 2 };
  return { pts: corners(SIDES[kind], size / 2 - corner), r: corner };
}

/**
 * The thinnest wall (mm) between the outside and the inside, 64-bit: the least of h_outer(u) - h_inner(u) over directions u (h = the
 * support function), which is the least distance between two nested convex outlines. It is least at a face direction or towards
 * a corner, so only those are tried. Below 0 when the inside sticks out.
 */
export function tubeWall(f) {
  const { outer, inner } = tubeSpecs(f);
  if (!inner) return Infinity;
  const O = core(outer), I = core(inner);
  const h = (C, a) => Math.max(...C.pts.map((p) => p[0] * Math.cos(a) + p[1] * Math.sin(a))) + C.r;
  const dirs = [];
  for (const s of [outer, inner]) if (s.kind !== 'round') for (let k = 0; k < SIDES[s.kind]; k++) dirs.push(faceAngle(SIDES[s.kind], k));
  for (const v of [...I.pts, [0, 0]]) for (const w of [...O.pts, [0, 0]]) { const x = v[0] - w[0], y = v[1] - w[1]; if (Math.hypot(x, y) > 1e-12) dirs.push(Math.atan2(y, x)); }
  if (!dirs.length) dirs.push(0);
  return Math.min(...dirs.map((a) => h(O, a) - h(I, a)));
}

/** The area (mm²) of the region inside an outline between the rays at a0 and a0 + sweep (radians), closed form. */
export function tubeArea(segs, a0 = 0, sweep = TAU) {
  const whole = sweep >= TAU - 1e-12;
  let area = 0;
  for (const s of segs) {
    if (s.type === 'circle') { area += s.r * s.r * (whole ? TAU : sweep) / 2; continue; }
    const t0 = Math.atan2(s.a[1], s.a[0]);
    let t1 = Math.atan2(s.b[1], s.b[0]);
    while (t1 <= t0) t1 += TAU;
    const clips = [];
    if (whole) clips.push([t0, t1]);
    else {
      const b0 = a0 - TAU * Math.floor(a0 / TAU);
      for (const k of [-2, -1, 0, 1]) { const lo = Math.max(t0, b0 + k * TAU), hi = Math.min(t1, b0 + sweep + k * TAU); if (hi > lo) clips.push([lo, hi]); }
    }
    for (const [lo, hi] of clips) {
      if (s.type === 'line') {
        const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l;
        const d = s.a[0] * nx + s.a[1] * ny, phi = Math.atan2(ny, nx);
        area += d * d / 2 * (Math.tan(hi - phi) - Math.tan(lo - phi));
      } else {
        const psi = (th) => {   // the angle about the arc's center where the ray at th meets it
          const ux = Math.cos(th), uy = Math.sin(th), along = s.c[0] * ux + s.c[1] * uy, side = s.c[0] * uy - s.c[1] * ux;
          const rho = along + Math.sqrt(Math.max(0, s.r * s.r - side * side));
          return Math.atan2(rho * uy - s.c[1], rho * ux - s.c[0]);
        };
        const p = psi(lo);
        let q = psi(hi);
        while (q < p - 1e-9) q += TAU;
        area += (s.r * s.r * (q - p) + s.c[0] * s.r * (Math.sin(q) - Math.sin(p)) - s.c[1] * s.r * (Math.cos(q) - Math.cos(p))) / 2;
      }
    }
  }
  return area;
}

/** The volume (mm³) of a profiled tube `height` long, cut to `sweep`° from `start`°. */
export function tubeVolume(f, sweep = 360, start = 0) {
  const { outer, inner } = tubeSpecs(f);
  const A = (spec, tag) => tubeArea(tubeOutline(spec, tag), start * Math.PI / 180, sweep * Math.PI / 180);
  return (A(outer, 'side') - (inner ? A(inner, 'inner') : 0)) * f.height;
}

/** A shape.err.* key when a profiled tube's sizes cannot make it, else null. */
export function tubeProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0;
  if (!TUBE_OUTERS.includes(tubeOuter(f)) || !TUBE_INNERS.includes(tubeInner(f))) return 'shape.err.kind';
  const size = tubeOuterSize(f);
  if (!(pos(size) && pos(f.height))) return 'shape.err.positive';
  if (tubeOuter(f) === 'square' && !(Number.isFinite(f.corner || 0) && (f.corner || 0) >= 0 && 2 * (f.corner || 0) <= size)) return 'shape.err.tube_corner';
  if (tubeInner(f) === 'none') return null;
  if (tubeInner(f) === 'same') { if (!pos(f.wall)) return 'shape.err.positive'; if (!(2 * f.wall < size)) return 'shape.err.tube_inside'; }
  else if (!pos(f.bore)) return 'shape.err.positive';
  const wall = tubeWall(f);
  if (!(wall > 0)) return 'shape.err.tube_inside';
  return wall < TUBE_LEAST_WALL - 1e-9 ? 'shape.err.tube_thin' : null;
}

/** An inside size for a newly chosen inner profile: the typed wall's size, made smaller until that wall is left all round. */
export function tubeFitBore(f) {
  const wall = f.wall >= TUBE_LEAST_WALL ? f.wall : TUBE_LEAST_WALL;
  let b = tubeOuterSize(f) - 2 * wall;
  for (let i = 0; i < 80 && b > 0 && tubeWall({ ...f, bore: b }) < wall - 1e-9; i++) b *= 0.97;
  return +Math.max(b, 0.001).toPrecision(3);
}

/**
 * A profiled tube standing on a plane, for both builds. `ex`, `ey`, `n`: the shape's own axes; `O`: its origin; `dir`: +1 or -1,
 * the side of the plane it rises to. → the flat and round faces of its sides:
 * [{ name: 'side'|'inner'|'side:s0'…, seg, plane?: { n (out of the material), p }, axis?: { o, r }, outer, entity }]
 */
export function tubeSides(f, { O, ex, ey, n }, dir) {
  const { outer, inner } = tubeSpecs(f);
  const W = (p, z = 0) => [0, 1, 2].map((i) => O[i] + ex[i] * p[0] + ey[i] * p[1] + n[i] * z);
  const D = (x, y) => [0, 1, 2].map((i) => ex[i] * x + ey[i] * y);
  const out = [];
  // the inside first: its round faces have the smaller radius, so a thin wall's outside facets can never be taken for them
  for (const [spec, tag, sign] of [[inner, 'inner', -1], [outer, 'side', 1]]) {
    if (!spec) continue;
    for (const seg of tubeOutline(spec, tag)) {
      const face = { name: seg.id, seg, outer: tag === 'side', entity: seg.id.split(':')[1] };
      if (seg.type === 'line') { const dx = seg.b[0] - seg.a[0], dy = seg.b[1] - seg.a[1], l = Math.hypot(dx, dy); face.plane = { n: D(sign * dy / l, -sign * dx / l), p: W([(seg.a[0] + seg.b[0]) / 2, (seg.a[1] + seg.b[1]) / 2], dir * f.height / 2) }; }
      else face.axis = { o: W(seg.c), r: seg.r };
      out.push(face);
    }
  }
  return out;
}
