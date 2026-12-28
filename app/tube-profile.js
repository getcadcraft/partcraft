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
 *   outer 'round'|'square'|'hex'|'oct'|'poly'          across (across the flats, when flat-sided; a round tube uses `diameter`)
 *   inner 'same'|'round'|'square'|'hex'|'oct'|'poly'|'none'   same = `wall` all round; a named profile = `bore` across (or bore diameter)
 *   corner (the radius of a square outside's corners)
 *   sides (0.16 MW.1026: 3 to 64, a polygon outside; 6 when absent)     boreSides (a polygon inside chosen by name; absent = the
 *   outside's count when that is a polygon, else 6)
 *   0.17 MW.1184: outer 'ellipse'|'slot' (two sizes of its own: length and width, length >= width; inner 'same' or 'none' only). A slot's
 *   ends are half rounds of half the width. The inside of a hollow ellipse is the outline pushed inward by `wall` (not a smaller ellipse).
 *   roundEnds (true: a round tube cut by angle ends in two half rounds of half the wall, outside the kept angle)
 */
export const TUBE_OUTERS = ['round', 'square', 'hex', 'oct', 'poly', 'ellipse', 'slot'];
export const TUBE_INNERS = ['same', 'round', 'square', 'hex', 'oct', 'poly', 'none'];
/** 0.17 MW.1184: the outsides sized by a length and a width. */
export const TUBE_OVALS = ['ellipse', 'slot'];
/** The least wall (mm) a new size may leave. */
export const TUBE_LEAST_WALL = 0.4;

export const TUBE_MIN_SIDES = 3;
export const TUBE_MAX_SIDES = 64;
const SIDES = { square: 4, hex: 6, oct: 8 };
/** The side count of a flat-sided spec. */
const count = (spec) => (spec.kind === 'poly' ? spec.n : SIDES[spec.kind]);
const TAU = 2 * Math.PI;

export const tubeOuter = (f) => f.outer || 'round';
export const tubeInner = (f) => f.inner || 'same';
export const tubeOval = (f) => f.kind === 'tube' && TUBE_OVALS.includes(tubeOuter(f));
/** A tube that the round tube's fields cannot describe. */
export const tubeProfiled = (f) => f.kind === 'tube' && (tubeOuter(f) !== 'round' || tubeInner(f) !== 'same' || tubeRounded(f));
/** Round ends need an even round wall (a round outside, the same or a round inside); whether the angle is cut is a separate matter. */
export const tubeEndsAllowed = (f) => tubeOuter(f) === 'round' && (tubeInner(f) === 'same' || tubeInner(f) === 'round');
/** True when the tube is built with its two half-round ends (a whole ring has no ends). */
export const tubeRounded = (f) => f.kind === 'tube' && f.roundEnds === true && tubeEndsAllowed(f) && (f.sweep ?? 360) < 360;
export const tubePolygonal = (f) => f.kind === 'tube' && (tubeOuter(f) === 'poly' || tubeInner(f) === 'poly');
/** The tubes Exact Solids builds: every whole one, and a polygon or rounded-end one cut by angle. */
export const tubeExact = (f) => f.kind === 'tube' && !tubeOval(f) && ((f.sweep ?? 360) >= 360 || tubePolygonal(f) || tubeRounded(f));
/** The outside's size: the diameter of a round one, across the flats else. */
export const tubeOuterSize = (f) => (tubeOuter(f) === 'round' ? f.diameter : tubeOval(f) ? f.length : f.across);

/** { outer: { kind, size, corner }, inner: the same or null for a solid bar } */
export function tubeSpecs(f) {
  if (tubeOval(f)) return ovalSpecs(f);
  const kind = tubeOuter(f), size = tubeOuterSize(f), corner = kind === 'square' ? f.corner || 0 : 0;
  const outer = { kind, size, corner, ...(kind === 'poly' ? { n: f.sides ?? 6 } : {}) };
  const ik = tubeInner(f);
  if (ik === 'none') return { outer, inner: null };
  const inKind = ik === 'same' ? kind : ik;
  const inSize = ik === 'same' ? size - 2 * f.wall : f.bore;
  const n = inKind !== 'poly' ? undefined : ik === 'same' ? outer.n : f.boreSides ?? (kind === 'poly' ? outer.n : 6);
  return { outer, inner: { kind: inKind, size: inSize, corner: inKind === 'square' ? Math.max(0, corner - (size - inSize) / 2) : 0, ...(n !== undefined ? { n } : {}) } };
}

function ovalSpecs(f) {
  const kind = tubeOuter(f), size = f.length, size2 = f.width, outer = { kind, size, size2, corner: 0 };
  if (tubeInner(f) === 'none') return { outer, inner: null };
  // a slot pushed inward is a smaller slot; an ellipse pushed inward keeps its own axes and carries the distance
  return { outer, inner: kind === 'slot' ? { ...outer, size: size - 2 * f.wall, size2: size2 - 2 * f.wall } : { ...outer, off: f.wall } };
}

/** The perimeter of an ellipse with half axes a and b (arithmetic-geometric mean: exact to 64 bits in a few steps). */
export function ellipsePerimeter(a, b) {
  let x = Math.max(a, b), y = Math.min(a, b), sum = x * x - (x * x - y * y) / 2, k = 1;
  for (let i = 0; i < 40; i++) {
    const c = (x - y) / 2;
    if (c <= 1e-15 * x) break;
    [x, y] = [(x + y) / 2, Math.sqrt(x * y)];
    sum -= k * c * c;
    k *= 2;
  }
  return TAU * sum / x;
}

/** The points of an ellipse pushed inward by `off`: a step by angle on the parametric form, a multiple of four so both axes mirror it. */
function ellipseRing(s, res) {
  const n = 4 * Math.ceil(res / 4);
  return Array.from({ length: n }, (_, i) => {
    const t = TAU * i / n, c = Math.cos(t), k = Math.sin(t), nx = s.b * c, ny = s.a * k, l = Math.hypot(nx, ny);
    return [s.a * c - s.off * nx / l, s.b * k - s.off * ny / l];
  });
}

/** A slot counter-clockwise: the flat at -v (s0), the end at +u (c0), the flat at +v (s1), the end at -u (c1). Length = width: two half rounds. */
function slotOutline({ size, size2 }, tag) {
  const r = size2 / 2, h = Math.max(0, (size - size2) / 2), out = [];
  const flat = h > 1e-9 * r;
  const end = (x, from, id) => ({ type: 'arc', c: [x, 0], r, a: [x, r * Math.sin(from)], mid: [x + r * Math.cos(from + Math.PI / 2), 0], b: [x, -r * Math.sin(from)], id });
  if (flat) out.push({ type: 'line', a: [-h, -r], b: [h, -r], id: `${tag}:s0` });
  out.push(end(h, -Math.PI / 2, `${tag}:c0`));
  if (flat) out.push({ type: 'line', a: [h, r], b: [-h, r], id: `${tag}:s1` });
  out.push(end(-h, Math.PI / 2, `${tag}:c1`));
  return out;
}

const at = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const faceAngle = (n, k) => -Math.PI / 2 + TAU * k / n;
/** The corners of the polygon with apothem h. */
const corners = (n, h) => Array.from({ length: n }, (_, k) => at(h / Math.cos(Math.PI / n), faceAngle(n, k) + Math.PI / n));

/**
 * The outline counter-clockwise as sketch-style segments ({ type: 'line'|'arc'|'circle', … }), each with `id`: `tag` for a round
 * outline, `tag:s<k>` for flat side k, `tag:c<k>` for the rounded corner after it.
 */
export function tubeOutline(spec, tag) {
  const { kind, size, corner } = spec;
  if (kind === 'ellipse') return [{ type: 'ellipse', c: [0, 0], a: size / 2, b: spec.size2 / 2, off: spec.off || 0, id: tag }];
  if (kind === 'slot') return slotOutline(spec, tag);
  if (kind === 'round') return [{ type: 'circle', c: [0, 0], r: size / 2, id: tag }];
  const n = count(spec), h = size / 2;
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
    if (s.type === 'ellipse') ellipseRing(s, res).forEach(push);
    else if (s.type === 'line') { push(s.a); push(s.b); }
    else if (s.type === 'circle') for (let i = 0; i < res; i++) push([s.c[0] + s.r * Math.cos(TAU * i / res), s.c[1] + s.r * Math.sin(TAU * i / res)]);
    else {
      const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
      let turn = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]) - a0;
      turn -= TAU * Math.floor(turn / TAU);
      if (s.cw) turn -= TAU;   // an arc walked clockwise (the inside of a cut or rounded loop)
      const q = Math.max(2, Math.ceil(res * Math.abs(turn) / TAU - 1e-9));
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
function core(spec) {
  const { kind, size, corner } = spec;
  if (kind === 'round') return { pts: [[0, 0]], r: size / 2 };
  return { pts: corners(count(spec), size / 2 - corner), r: corner };
}

/**
 * The thinnest wall (mm) between the outside and the inside, 64-bit: the least of h_outer(u) - h_inner(u) over directions u (h = the
 * support function), which is the least distance between two nested convex outlines. It is least at a face direction or towards
 * a corner, so only those are tried. Below 0 when the inside sticks out.
 */
export function tubeWall(f) {
  const { outer, inner } = tubeSpecs(f);
  if (!inner) return Infinity;
  if (tubeOval(f)) return f.wall;   // the inside is the outline pushed in: the same everywhere
  const O = core(outer), I = core(inner);
  const h = (C, a) => Math.max(...C.pts.map((p) => p[0] * Math.cos(a) + p[1] * Math.sin(a))) + C.r;
  const dirs = [];
  for (const s of [outer, inner]) if (s.kind !== 'round') for (let k = 0; k < count(s); k++) dirs.push(faceAngle(count(s), k));
  for (const v of [...I.pts, [0, 0]]) for (const w of [...O.pts, [0, 0]]) { const x = v[0] - w[0], y = v[1] - w[1]; if (Math.hypot(x, y) > 1e-12) dirs.push(Math.atan2(y, x)); }
  if (!dirs.length) dirs.push(0);
  return Math.min(...dirs.map((a) => h(O, a) - h(I, a)));
}

/** The area (mm²) of the region inside an outline between the rays at a0 and a0 + sweep (radians), closed form. */
export function tubeArea(segs, a0 = 0, sweep = TAU) {
  const whole = sweep >= TAU - 1e-12;
  let area = 0;
  for (const s of segs) {
    if (s.type === 'ellipse') { area += Math.PI * s.a * s.b - ellipsePerimeter(s.a, s.b) * s.off + Math.PI * s.off * s.off; continue; }   // never cut by angle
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

/** Where the ray at angle th from the axis meets one segment of an outline. */
function rayPoint(s, th) {
  const ux = Math.cos(th), uy = Math.sin(th);
  let rho;
  if (s.type === 'circle') rho = s.r;
  else if (s.type === 'line') {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], nx = dy, ny = -dx;
    rho = (s.a[0] * nx + s.a[1] * ny) / (ux * nx + uy * ny);
  } else { const along = s.c[0] * ux + s.c[1] * uy, side = s.c[0] * uy - s.c[1] * ux; rho = along + Math.sqrt(Math.max(0, s.r * s.r - side * side)); }
  return [rho * ux, rho * uy];
}

/** The part of an outline between the rays at a0 and a0 + phi (radians), as segments counter-clockwise from a0. */
function between(segs, a0, phi) {
  const out = [], b0 = a0 - TAU * Math.floor(a0 / TAU);
  for (const s of segs) {
    let t0 = b0, t1 = b0 + phi;
    if (s.type !== 'circle') {
      t0 = Math.atan2(s.a[1], s.a[0]); t1 = Math.atan2(s.b[1], s.b[0]);
      while (t1 <= t0) t1 += TAU;
    }
    for (const k of s.type === 'circle' ? [0] : [-2, -1, 0, 1, 2]) {
      const lo = Math.max(t0 + k * TAU, b0), hi = Math.min(t1 + k * TAU, b0 + phi);
      if (!(hi - lo > 1e-9)) continue;
      const piece = { type: s.type === 'line' ? 'line' : 'arc', a: rayPoint(s, lo), b: rayPoint(s, hi), id: s.id };
      if (piece.type === 'arc') Object.assign(piece, { c: s.c, r: s.r, mid: rayPoint(s, (lo + hi) / 2) });
      out.push([lo, piece]);
    }
  }
  return out.sort((x, y) => x[0] - y[0]).map((x) => x[1]);
}

const back = (s) => ({ ...s, a: s.b, b: s.a, ...(s.type === 'arc' ? { cw: true } : {}) });

/**
 * A tube cut by angle as ONE closed outline, counter-clockwise (`sweep`° from `start`°, below 360): the outside, the end at the
 * far angle (`cut1`), the inside walked back, the end at the start angle (`cut0`). The ends are straight lines, or with rounded
 * ends half rounds of half the wall that lie outside the kept angle.
 */
export function tubeLoop(f, sweep = f.sweep ?? 360, start = f.start || 0) {
  const { outer, inner } = tubeSpecs(f);
  const a0 = start * Math.PI / 180, phi = sweep * Math.PI / 180, a1 = a0 + phi;
  if (tubeRounded(f)) {
    const R = outer.size / 2, r = inner.size / 2, m = (R + r) / 2, h = (R - r) / 2;
    const arc = (c, rad, from, to, id, cw) => ({ type: 'arc', c, r: rad, a: [c[0] + rad * Math.cos(from), c[1] + rad * Math.sin(from)], mid: [c[0] + rad * Math.cos((from + to) / 2), c[1] + rad * Math.sin((from + to) / 2)], b: [c[0] + rad * Math.cos(to), c[1] + rad * Math.sin(to)], id, ...(cw ? { cw: true } : {}) });
    return [arc([0, 0], R, a0, a1, 'side'), arc(at(m, a1), h, a1, a1 + Math.PI, 'cut1'), arc([0, 0], r, a1, a0, 'inner', true), arc(at(m, a0), h, a0 + Math.PI, a0 + TAU, 'cut0')];
  }
  const out = between(tubeOutline(outer, 'side'), a0, phi);
  const hole = inner ? between(tubeOutline(inner, 'inner'), a0, phi).reverse().map(back) : [];
  const line = (a, b, id) => ({ type: 'line', a, b, id });
  const first = out[0].a, last = out[out.length - 1].b;
  if (!hole.length) return [...out, line(last, [0, 0], 'cut1'), line([0, 0], first, 'cut0')];
  return [...out, line(last, hole[0].a, 'cut1'), ...hole, line(hole[hole.length - 1].b, first, 'cut0')];
}

/** The volume (mm³) of a profiled tube `height` long, cut to `sweep`° from `start`°. */
export function tubeVolume(f, sweep = 360, start = 0) {
  const { outer, inner } = tubeSpecs(f);
  if (tubeRounded(f)) {   // the ring slice and one whole circle of half the wall (the two half rounds)
    const R = outer.size / 2, r = inner.size / 2, h = (R - r) / 2;
    return ((sweep * Math.PI / 180) * (R - r) * (R + r) / 2 + Math.PI * h * h) * f.height;
  }
  const A = (spec, tag) => tubeArea(tubeOutline(spec, tag), start * Math.PI / 180, sweep * Math.PI / 180);
  return (A(outer, 'side') - (inner ? A(inner, 'inner') : 0)) * f.height;
}

/** A shape.err.* key when a profiled tube's sizes cannot make it, else null. */
export function tubeProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0;
  if (!TUBE_OUTERS.includes(tubeOuter(f)) || !TUBE_INNERS.includes(tubeInner(f))) return 'shape.err.kind';
  const size = tubeOuterSize(f);
  if (!(pos(size) && pos(f.height))) return 'shape.err.positive';
  if (tubeOval(f)) return ovalProblem(f);
  const sidesOk = (n) => Number.isInteger(n) && n >= TUBE_MIN_SIDES && n <= TUBE_MAX_SIDES;
  if (tubeOuter(f) === 'poly' && !sidesOk(f.sides ?? 6)) return 'shape.err.tube_sides';
  if (tubeInner(f) === 'poly' && !sidesOk(tubeSpecs(f).inner.n)) return 'shape.err.tube_sides';
  if (tubeOuter(f) === 'square' && !(Number.isFinite(f.corner || 0) && (f.corner || 0) >= 0 && 2 * (f.corner || 0) <= size)) return 'shape.err.tube_corner';
  if (tubeInner(f) === 'none') return null;
  if (tubeInner(f) === 'same') { if (!pos(f.wall)) return 'shape.err.positive'; if (!(2 * f.wall < size)) return 'shape.err.tube_inside'; }
  else if (!pos(f.bore)) return 'shape.err.positive';
  const wall = tubeWall(f);
  if (!(wall > 0)) return 'shape.err.tube_inside';
  if (wall < TUBE_LEAST_WALL - 1e-9) return 'shape.err.tube_thin';
  if (tubeRounded(f)) {   // the two half rounds meet when the gap left between the ends is too small
    const gap = (360 - f.sweep) * Math.PI / 180, { inner } = tubeSpecs(f), h = (size - inner.size) / 4, m = (size + inner.size) / 4;
    if (gap < Math.PI && m * Math.sin(gap / 2) <= h * (1 + 1e-9)) return 'shape.err.tube_ends';
  }
  return null;
}

/** The largest even wall an ellipse takes: its smallest radius of curvature (a thicker one crosses itself at the long ends). */
export const ellipseWallMax = (f) => (f.width / 2) ** 2 / (f.length / 2);

function ovalProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0;
  if (!(pos(f.length) && pos(f.width))) return 'shape.err.positive';
  if (f.length < f.width) return 'shape.err.oval_length';
  if ((f.sweep ?? 360) < 360) return 'shape.err.oval_sweep';
  if (tubeInner(f) === 'none') return null;
  if (tubeInner(f) !== 'same') return 'shape.err.oval_inner';
  if (!pos(f.wall)) return 'shape.err.positive';
  if (f.wall < TUBE_LEAST_WALL - 1e-9) return 'shape.err.tube_thin';
  if (tubeOuter(f) === 'slot') return 2 * f.wall < f.width ? null : 'shape.err.tube_inside';
  return f.wall < ellipseWallMax(f) ? null : 'shape.err.ellipse_wall';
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
      else if (seg.type !== 'ellipse') face.axis = { o: W(seg.c), r: seg.r };
      out.push(face);
    }
  }
  return out;
}
