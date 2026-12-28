/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-roll.js — 0.16 MW.1430: Contour roll. An open profile of lines and arcs given the sheet's thickness and turned round an
 * axis into a sheet, alone or joined to a straight edge of a sheet that is there, and how it lies flat (DOM-free).
 *
 * The meridian plane: x = distance from the axis, y = along the axis. The profile is one face of the sheet (the "drawn" face), the
 * other face is t beside it (side +1: to the left of the travel direction). A sharp corner becomes a bend of the sheet's inside
 * radius. The thick section is turned by `angle` round the axis (less the seam gap at a full turn).
 *
 * The flat pattern:
 *   one line along the axis   a rectangle: the neutral layer's arc (the bend allowance of a bend of that inside radius) × the line
 *   one leaning line          the ring sector of the cone at its neutral layer (slant lengths as radii, angle × sin of the lean)
 *   corners or arcs           unrolled about the axis to a straight section angle × R, then unfolded with its bends; R is the
 *                             middle of the neutral line, a typed radius or a typed length. It cannot lie flat without stretch:
 *                             the piece carries the largest stretch and shrink in percent.
 *
 * The sheet state gets one piece k: 'roll'; sheet-unfold.js maps the built face A back with rollMatcher and rollFlat.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { pointXY } from './sketch.js';
import { withDerived } from './sketch-block.js';
import { findEdge } from './brep.js';
// (the unroll choices and axis kinds live in sheetmetal.js, with the file reader)
export { ROLL_UNROLL, ROLL_AXES } from './sheetmetal.js';
import { t } from './i18n.js';

const DEG = Math.PI / 180, TAU = 2 * Math.PI;

const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul2 = (a, s) => [a[0] * s, a[1] * s];
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
const cr2 = (a, b) => a[0] * b[1] - a[1] * b[0];
const len2 = (a) => Math.hypot(a[0], a[1]);
const unit2 = (a) => mul2(a, 1 / (len2(a) || 1));
const left2 = (a) => [-a[1], a[0]];
const wrap = (x) => ((x % TAU) + TAU) % TAU;
const n4 = (v) => +(+v).toFixed(4);
const at = (c, r, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];

/** An error the kernel turns into a feature message: { code, params }. */
const refuse = (code, params) => { const e = new Error(code); e.roll = code; e.params = params; throw e; };

// ---------------------------------------------------------------- the chain
/** The sketch's lines and arcs as one open chain in travel order: [{ type:'line', a, b } | { type:'arc', c, r, a, b, mid }] (sketch units). */
export function sketchChain(sketch) {
  const sk = withDerived(sketch), raw = [];
  for (const e of sk.entities) {
    if (e.construction || e.type === 'point') continue;
    if (e.type === 'line') raw.push({ type: 'line', a: pointXY(sk, e.p1), b: pointXY(sk, e.p2) });
    else if (e.type === 'arc') {
      const c = pointXY(sk, e.c), s = pointXY(sk, e.s), en = pointXY(sk, e.e), r = len2(sub2(s, c));
      const a0 = Math.atan2(s[1] - c[1], s[0] - c[0]);
      let sw = wrap(Math.atan2(en[1] - c[1], en[0] - c[0]) - a0);
      if (sw < 1e-9) sw = TAU;
      raw.push({ type: 'arc', c, r, a: s, b: en, mid: at(c, r, a0 + sw / 2) });
    } else refuse(e.type === 'spline' ? 'spline' : e.type === 'circle' || e.type === 'ellipse' ? 'closed' : 'kind');
  }
  if (!raw.length) refuse('empty');
  const tol = 1e-6 * Math.max(1, ...raw.flatMap((p) => [len2(p.a), len2(p.b)]));
  const same = (a, b) => len2(sub2(a, b)) <= tol;
  if (raw.some((p) => p.type === 'line' && same(p.a, p.b))) refuse('empty');
  const degree = (p) => raw.reduce((k, s) => k + (same(s.a, p) ? 1 : 0) + (same(s.b, p) ? 1 : 0), 0);
  if (raw.some((s) => degree(s.a) > 2 || degree(s.b) > 2)) refuse('branch');
  const ends = raw.flatMap((s) => [s.a, s.b]).filter((p) => degree(p) === 1);
  if (!ends.length) refuse('closed');
  if (ends.length !== 2) refuse('pieces');
  // start at the end nearer the sketch origin
  let cur = len2(ends[0]) <= len2(ends[1]) + tol ? ends[0] : ends[1];
  const used = new Set(), out = [];
  while (used.size < raw.length) {
    const i = raw.findIndex((s, k) => !used.has(k) && (same(s.a, cur) || same(s.b, cur)));
    if (i < 0) refuse('pieces');
    used.add(i);
    const s = raw[i], fwd = same(s.a, cur);
    out.push({ ...s, a: fwd ? s.a : s.b, b: fwd ? s.b : s.a });
    cur = fwd ? s.b : s.a;
  }
  return out;
}

/** A piece in the meridian plane with its travel data. Arcs get a0 and the signed sweep from their ends and middle. */
function travel(p) {
  if (p.type === 'line') return { type: 'line', a: p.a, b: p.b, d: unit2(sub2(p.b, p.a)), len: len2(sub2(p.b, p.a)) };
  const ang = (q) => Math.atan2(q[1] - p.c[1], q[0] - p.c[0]);
  const a0 = ang(p.a), full = wrap(ang(p.b) - a0), leftway = wrap(ang(p.mid) - a0) < full, sw = leftway ? full : full - TAU;
  return { type: 'arc', c: p.c, r: p.r, a: p.a, b: p.b, a0, sw, len: p.r * Math.abs(sw) };
}
const dirAt = (p, f) => (p.type === 'line' ? p.d : mul2(left2([Math.cos(p.a0 + p.sw * f), Math.sin(p.a0 + p.sw * f)]), Math.sign(p.sw)));
const ptAt = (p, f) => (p.type === 'line' ? add2(p.a, mul2(sub2(p.b, p.a), f)) : at(p.c, p.r, p.a0 + p.sw * f));

/**
 * The chain in the sketch's plane → in the meridian plane of the axis (o2, d2 in the sketch's plane): x = distance from the axis,
 * y = along it. Refuses a chain that touches or crosses the axis.
 */
export function toMeridian(chain, o2, d2) {
  const d = unit2(d2), perp = (p) => cr2(d, sub2(p, o2));
  const samples = chain.flatMap((p) => { const q = travel(p); return Array.from({ length: p.type === 'arc' ? 65 : 2 }, (_, i) => ptAt(q, i / (p.type === 'arc' ? 64 : 1))); });
  const size = Math.max(1, ...samples.map((p) => len2(sub2(p, o2))));
  const vals = samples.map(perp), tol = 1e-6 * size;
  if (vals.some((v) => Math.abs(v) <= tol) || (vals.some((v) => v > 0) && vals.some((v) => v < 0))) refuse('crosses');
  const s = vals[0] > 0 ? 1 : -1;
  const map = (p) => [s * perp(p), dot2(sub2(p, o2), d)];
  return chain.map((p) => (p.type === 'line' ? { type: 'line', a: map(p.a), b: map(p.b) } : { type: 'arc', c: map(p.c), r: p.r, a: map(p.a), b: map(p.b), mid: map(p.mid) }));
}

/** Which side the thickness goes by default: away from the axis (a section square to it: along the axis). */
export function defaultSide(chain) {
  const ps = chain.map(travel);
  let sx = 0, sy = 0, total = 0;
  for (const p of ps) for (let i = 0; i < 8; i++) { const n = left2(dirAt(p, (i + 0.5) / 8)); sx += n[0] * p.len / 8; sy += n[1] * p.len / 8; total += p.len / 8; }
  if (Math.abs(sx) > 1e-6 * total) return Math.sign(sx);
  return sy < 0 ? -1 : 1;
}

// ---------------------------------------------------------------- the corners
/** Where the curves of p and q, each moved by `rp` to the side `tau`, cross: the centre of the corner's bend. */
function bendCentre(p, q, tau, rp, corner) {
  const offset = (s) => {
    if (s.type === 'line') return { line: true, o: add2(s.a, mul2(left2(s.d), tau * rp)), d: s.d };
    const R = s.r - tau * Math.sign(s.sw) * rp;
    return R > 1e-9 ? { line: false, c: s.c, R } : null;
  };
  const A = offset(p), B = offset(q);
  if (!A || !B) return null;
  const hits = [];
  const lineCircle = (l, c) => {
    const w = sub2(l.o, c.c), b = dot2(w, l.d), h = b * b - dot2(w, w) + c.R * c.R;
    if (h < -1e-9) return;
    for (const s of [-1, 1]) hits.push(add2(l.o, mul2(l.d, -b + s * Math.sqrt(Math.max(0, h)))));
  };
  if (A.line && B.line) {
    const den = cr2(A.d, B.d);
    if (Math.abs(den) < 1e-12) return null;
    hits.push(add2(A.o, mul2(A.d, cr2(sub2(B.o, A.o), B.d) / den)));
  } else if (A.line) lineCircle(A, B);
  else if (B.line) lineCircle(B, A);
  else {
    const d = sub2(B.c, A.c), l = len2(d);
    if (l < 1e-12) return null;
    const x = (l * l + A.R * A.R - B.R * B.R) / (2 * l), h = A.R * A.R - x * x;
    if (h < -1e-9) return null;
    const u = unit2(d), m = add2(A.c, mul2(u, x));
    for (const s of [-1, 1]) hits.push(add2(m, mul2(left2(u), s * Math.sqrt(Math.max(0, h)))));
  }
  hits.sort((a, b) => len2(sub2(a, corner)) - len2(sub2(b, corner)));
  return hits[0] || null;
}
/** The foot of the centre C on a piece, as the fraction along it. */
function footOf(s, C) {
  if (s.type === 'line') return dot2(sub2(C, s.a), s.d) / s.len;
  const a = Math.atan2(C[1] - s.c[1], C[0] - s.c[0]);
  let x = wrap((a - s.a0) * Math.sign(s.sw));
  if (x > Math.abs(s.sw) + Math.PI) x -= TAU;
  return x / Math.abs(s.sw);
}

/**
 * The drawn face with every sharp corner made a bend: [{ type, …, corner?: n }] in travel order. side: which way the thickness
 * goes; r: the sheet's inside radius.
 */
export function filletChain(chain, { side, r, th }) {
  const ps = chain.map(travel);
  const from = ps.map(() => 0), to = ps.map(() => 1), corners = [];
  for (let i = 0; i + 1 < ps.length; i++) {
    const u = dirAt(ps[i], 1), w = dirAt(ps[i + 1], 0), theta = Math.atan2(cr2(u, w), dot2(u, w));
    if (Math.abs(theta) < 1e-4) { corners.push(null); continue; }
    if (Math.abs(Math.abs(theta) - Math.PI) < 1e-4) refuse('fold');
    const tau = Math.sign(theta), rp = side * tau > 0 ? r + th : r;
    const C = bendCentre(ps[i], ps[i + 1], tau, rp, ps[i].b);
    if (!C) refuse('short', { n: i + 1 });
    to[i] = footOf(ps[i], C);
    from[i + 1] = footOf(ps[i + 1], C);
    corners.push({ C, rp, tau });
  }
  const out = [];
  ps.forEach((p, i) => {
    if (to[i] - from[i] < -1e-7 || to[i] > 1 + 1e-7 || from[i] < -1e-7) refuse('short', { n: i + 1 });
    if ((to[i] - from[i]) * p.len > 1e-7) {
      const a = ptAt(p, from[i]), b = ptAt(p, to[i]);
      out.push(p.type === 'line' ? { ...p, a, b, len: len2(sub2(b, a)) } : { ...p, a, b, a0: p.a0 + p.sw * from[i], sw: p.sw * (to[i] - from[i]), len: p.len * (to[i] - from[i]) });
    }
    const c = corners[i];
    if (!c) return;
    const footPoint = (s, f) => (s.type === 'line' ? ptAt(s, f) : add2(s.c, mul2(unit2(sub2(c.C, s.c)), s.r)));
    const a = footPoint(p, to[i]), b = footPoint(ps[i + 1], from[i + 1]);
    const a0 = Math.atan2(a[1] - c.C[1], a[0] - c.C[0]);
    let sw = wrap(Math.atan2(b[1] - c.C[1], b[0] - c.C[0]) - a0);
    if (c.tau < 0) sw -= TAU;
    out.push({ type: 'arc', c: c.C, r: c.rp, a, b, a0, sw, len: c.rp * Math.abs(sw), corner: true });
  });
  return out;
}

// ---------------------------------------------------------------- the thick section
/**
 * The section: the drawn face, the other face, the neutral line and the developed length.
 *   opts { side, r, th, k, allow(theta, ri) → { ba, deduction, from }, rollTheta (radians swept) }
 * → { pieces: [{ face pieces A (drawn) with the other face b, len (developed), s0 (developed start), ri, theta, ba, na, nb }], total,
 *      loop (the polygon of the section), minX }
 */
export function thickSection(drawn, { side, th, k, allow, res = 64 }) {
  let s0 = 0;
  const pieces = drawn.map((p) => {
    let other, len = p.len, ri = null, theta = 0, al = null, neutral, nx;
    if (p.type === 'line') {
      const n = mul2(left2(p.d), side);
      other = { type: 'line', a: add2(p.a, mul2(n, th)), b: add2(p.b, mul2(n, th)) };
      const w = n[0] >= -1e-12 ? k * th : (1 - k) * th;
      neutral = { type: 'line', a: add2(p.a, mul2(n, w)), b: add2(p.b, mul2(n, w)) };
      nx = Math.abs(n[0]);
    } else {
      const tau = Math.sign(p.sw), R = p.r - side * tau * th;
      if (!(R > 1e-9)) refuse('tight', { r: n4(p.r), t: n4(th) });
      other = { type: 'arc', c: p.c, r: R, a: at(p.c, R, p.a0), b: at(p.c, R, p.a0 + p.sw), a0: p.a0, sw: p.sw };
      ri = Math.min(p.r, R);
      theta = Math.abs(p.sw);
      al = allow(theta, ri);
      len = al.ba;
      neutral = { type: 'arc', c: p.c, r: al.ba / theta, a0: p.a0, sw: p.sw };
    }
    const out = { a: p, b: other, neutral, len, s0, ri, theta, al, nx, corner: !!p.corner };
    s0 += len;
    return out;
  });
  const sample = (s) => {
    if (s.type === 'line') return [s.a, s.b];
    const n = Math.max(6, Math.ceil(Math.abs(s.sw) / TAU * res));
    return Array.from({ length: n + 1 }, (_, i) => ptAt(s, i / n));
  };
  const run = (key) => pieces.flatMap((p, i) => sample(p[key]).slice(i ? 1 : 0));
  const A = run('a'), B = run('b');
  const minX = Math.min(...A.map((p) => p[0]), ...B.map((p) => p[0]));
  if (!(minX > 1e-6)) refuse('crosses');
  return { pieces, total: s0, loop: [...A, ...[...B].reverse()], minX };
}

// ---------------------------------------------------------------- unrolling
/** The neutral line's samples → [x, developed length]. */
function neutralSamples(sec) {
  return sec.pieces.flatMap((p) => Array.from({ length: 33 }, (_, i) => ({ x: ptAt(p.neutral, i / 32)[0], s: p.s0 + p.len * i / 32 })));
}
/** The single leaning or axial line of an exact roll, or null. */
const exactLine = (sec) => (sec.pieces.length === 1 && sec.pieces[0].a.type === 'line' ? sec.pieces[0] : null);

/**
 * How the section lies flat. → { kind: 'cyl'|'cone'|'rect', R (the radius the turned angle is multiplied by), sinA, s1, s2,
 *   stretch, shrink (percent), markR (the radius on the roll marks), rn (neutral radius at the start) }
 */
export function unrollOf(sec, { mode, unrollR, unrollL, theta, th, allow }) {
  const one = exactLine(sec);
  if (one) {
    const { a, b } = one;
    const n = unit2(sub2(one.b.a, a.a));   // across the sheet, from the drawn face
    const xa = a.a[0], xb = a.b[0], slope = Math.abs(xb - xa) / a.len;
    if (slope < 1e-9) {   // a cylinder: a bend of the inside radius
      const ri = Math.min(xa, xa + n[0] * th), al = allow(theta, ri), R = al.ba / theta;
      return { kind: 'cyl', R, ri, ba: al.ba, stretch: 0, shrink: 0, markR: ri, ends: [R, R] };
    }
    // a cone or a flat ring: the neutral layer k·t from the face nearer the axis (k by the bend table's row at the mean radius)
    const mid = (xa + xb) / 2 + Math.min(0, n[0] * th), al = allow(theta, mid);
    const k = Math.max(0, Math.min(1, (al.ba / theta - mid) / th));
    const w = n[0] >= -1e-12 ? k * th : (1 - k) * th;
    const x1 = xa + n[0] * w, x2 = xb + n[0] * w, sinA = Math.min(1, Math.abs(x2 - x1) / a.len);
    return { kind: 'cone', R: Math.min(x1, x2), sinA, s1: x1 / sinA, s2: x2 / sinA, stretch: 0, shrink: 0, markR: Math.min(xa, xb) + Math.min(0, n[0] * th), ends: [x1, x2] };
  }
  const samples = neutralSamples(sec);
  let R;
  if (mode === 'radius') R = unrollR;
  else if (mode === 'length') R = unrollL / theta;
  else {
    const half = sec.total / 2, p = sec.pieces.find((q) => half <= q.s0 + q.len) || sec.pieces[sec.pieces.length - 1];
    R = ptAt(p.neutral, p.len > 0 ? Math.max(0, Math.min(1, (half - p.s0) / p.len)) : 0)[0];
  }
  if (!(R > 1e-9)) refuse('unroll');
  const hi = Math.max(...samples.map((s) => s.x)), lo = Math.min(...samples.map((s) => s.x));
  return { kind: 'rect', R, stretch: Math.max(0, hi / R - 1) * 100, shrink: Math.max(0, 1 - lo / R) * 100, markR: R, ends: [R, R] };
}

// ---------------------------------------------------------------- the flat (used by sheet-unfold.js)
/** The flat point at the turned angle phi and the developed length y of a roll piece. */
export function rollFlat(pc, phi, y) {
  const u = pc.un, fr = pc.frame;
  if (u.kind === 'cone') {
    const s = u.s1 + (u.s2 - u.s1) * (pc.total > 0 ? y / pc.total : 0), ang = fr.turn * phi * u.sinA;
    return [fr.fo[0] + s * Math.cos(ang), fr.fo[1] + s * Math.sin(ang)];
  }
  const Y = fr.y0 + fr.yd * y, X = phi * u.R;
  return [fr.fo[0] + fr.across[0] * X + fr.along[0] * Y, fr.fo[1] + fr.across[1] * X + fr.along[1] * Y];
}
/** The inverse of rollFlat: a flat point → [the turned angle phi, the developed length y] (MW.1523). */
export function rollUnflat(pc, p) {
  const u = pc.un, fr = pc.frame, dx = p[0] - fr.fo[0], dy = p[1] - fr.fo[1];
  if (u.kind === 'cone') {
    const s = Math.hypot(dx, dy), slack = Math.max(0, TAU - pc.phi * u.sinA) / 2;
    const ang = wrap(fr.turn * Math.atan2(dy, dx) + slack) - slack;
    return [ang / u.sinA, (s - u.s1) / (u.s2 - u.s1) * pc.total];
  }
  return [(dx * fr.across[0] + dy * fr.across[1]) / u.R, (dx * fr.along[0] + dy * fr.along[1] - fr.y0) / fr.yd];
}
/** The points of the flat that are exact: the ends of the roll at every boundary of the section. */
export const rollKeyPoints = (pc) => [...new Set([0, ...pc.cuts.map((c) => c.s0), pc.total])].flatMap((y) => [rollFlat(pc, 0, y), rollFlat(pc, pc.phi, y)]);

/** The circle a flat edge of a cone roll lies on (both ends at one slant distance), or null. */
export function rollCircle(pc, p, q) {
  const tol = 1e-4 * Math.max(1, pc.total);   // the mesh keeps its vertices to single precision or so
  if (pc.un.kind !== 'cone' || Math.abs(p[1] - q[1]) > tol) return null;
  if (p[1] > tol && p[1] < pc.total - tol) return null;
  const s = pc.un.s1 + (pc.un.s2 - pc.un.s1) * (p[1] / pc.total);
  return { c: [...pc.frame.fo], r: s };
}

/** The radial and tangential unit vectors of a roll piece's frame at the angle phi. */
const spin = (g, phi) => ({
  er: V.add(V.mul(g.er, Math.cos(phi)), V.mul(g.et, Math.sin(phi))),
  et: V.add(V.mul(g.et, Math.cos(phi)), V.mul(g.er, -Math.sin(phi))),
});
const space = (g, phi, x, y) => V.add(V.add(g.o, V.mul(g.a, y)), V.mul(spin(g, phi).er, x));

/** A point on a roll, for showing where it is: half way round, at the middle of its first piece. */
export function rollSpot(pc) {
  const [x, y] = ptAt(travelOf(pc.cuts[0].a), 0.5);
  return space(pc.g, pc.phi / 2, x, y);
}
const travelOf = (p) => (p.type === 'line' ? { type: 'line', a: p.a, b: p.b } : p);

/** The matcher of sheet-unfold.js: a triangle of the built body that lies on face A → [[phi, developed y] ×3], else null. */
export function rollMatcher(pc, th, tol) {
  const g = pc.g, delta = pc.phi / pc.nseg;
  const faces = pc.cuts.map((c) => ({ c, s: pc.aDrawn ? c.a : c.b }));
  const xMax = Math.max(...faces.flatMap(({ s }) => (s.type === 'line' ? [s.a[0], s.b[0]] : [s.c[0] + s.r])));
  const sag = xMax * (1 - Math.cos(delta / 2)) + Math.max(0, ...faces.map(({ s }) => (s.type === 'arc' ? s.r * (1 - Math.cos(Math.PI / 64)) : 0)));
  const near = (x, y) => {
    let best = null;
    for (const { c, s } of faces) {
      let f, d;
      if (s.type === 'line') {
        const v = sub2(s.b, s.a);
        f = Math.max(0, Math.min(1, dot2(sub2([x, y], s.a), v) / dot2(v, v)));
        d = len2(sub2([x, y], add2(s.a, mul2(v, f))));
      } else {
        let w = wrap((Math.atan2(y - s.c[1], x - s.c[0]) - s.a0) * Math.sign(s.sw));
        if (w > Math.abs(s.sw) + Math.PI) w -= TAU;
        f = Math.max(0, Math.min(1, w / Math.abs(s.sw)));
        d = len2(sub2([x, y], ptAt(s, f)));
      }
      if (!best || d < best.d) best = { d, f, c, s };
    }
    return best;
  };
  const coords = (q) => {
    const d = V.sub(q, g.o), y = V.dot(d, g.a), rad = V.sub(d, V.mul(g.a, y)), x = V.len(rad);
    let phi = Math.atan2(V.dot(rad, g.et), V.dot(rad, g.er));
    if (phi < -Math.min(0.05, (TAU - pc.phi) / 2)) phi += TAU;   // the angle is cut in the middle of the part left open
    return { x, y, phi };
  };
  return {
    pc, order: 0,
    tri(ps, n, cen) {
      const raw = [];
      for (const q of ps) {
        const { x, y, phi } = coords(q);
        const slack = Math.min(delta / 2, (tol + sag) * 4 / Math.max(x, 1e-6));
        if (phi < -slack || phi > pc.phi + slack) return null;
        const h = near(x, y);
        if (h.d > tol + sag) return null;
        const p = Math.max(0, Math.min(pc.phi, Math.abs(phi) * x <= 2 * tol ? 0 : phi));
        raw.push([Math.abs(p - pc.phi) * x <= 2 * tol ? pc.phi : p, h.c.s0 + h.c.len * h.f]);
      }
      const { x, y, phi } = coords(cen), h = near(x, y);
      if (h.d > tol + sag + 0.02 * th) return null;
      if (n) {
        // the face's outward normal in the meridian plane: away from the other face
        const tan = h.s.type === 'line' ? unit2(sub2(h.s.b, h.s.a)) : dirAt(h.s, h.f), nl = mul2(left2(tan), pc.aDrawn ? -pc.side : pc.side);
        const out = V.add(V.mul(spin(g, phi).er, nl[0]), V.mul(g.a, nl[1]));
        if (V.dot(n, out) < Math.cos(Math.min(1, delta * 1.2 + 0.25))) return null;
      }
      return pc.closed ? acrossSeam(raw) : raw;
    },
  };
}

/** MW.1523: a triangle of a closed tube that reaches over its rip is cut there: { many: [triangles] } in (phi, y). */
function acrossSeam(raw) {
  const phis = raw.map((q) => q[0]);
  if (Math.max(...phis) - Math.min(...phis) <= Math.PI) return raw;
  const tri = raw.map(([p, y]) => [p < Math.PI ? p + TAU : p, y]);
  const clip = (keep) => {
    const out = [];
    tri.forEach((a, i) => {
      const b = tri[(i + 1) % 3], ia = keep(a[0] - TAU) , ib = keep(b[0] - TAU);
      if (ia) out.push(a);
      if (ia !== ib && a[0] !== TAU && b[0] !== TAU) out.push([TAU, a[1] + (b[1] - a[1]) * (TAU - a[0]) / (b[0] - a[0])]);
    });
    return out;
  };
  const fan = (l) => l.slice(2).map((_, i) => [l[0], l[i + 1], l[i + 2]]);
  return { many: [...fan(clip((d) => d <= 0)), ...fan(clip((d) => d >= 0).map(([p, y]) => [p - TAU, y]))] };
}

/** A straight edge at an end of an alone or joined roll → the tangent wall there, as straightEdge gives it, or null. */
export function rollEnd(state, a, b, tol) {
  for (const pc of state.pieces) {
    if (pc.k !== 'roll') continue;
    for (const w of pc.ends) {
      const d = V.sub(w.p1, w.p0), l = V.len(d), e = V.mul(d, 1 / l);
      for (const [h, v] of [[0, w.v], [state.t, V.mul(w.v, -1)]]) {   // the edge on face A, or on the other face
        const on = (q) => { const s = V.dot(V.sub(q, w.p0), e), off = V.sub(V.sub(q, V.add(w.p0, V.mul(e, s))), V.mul(w.v, -h)); return s >= -tol && s <= l + tol && V.len(off) <= tol; };
        if (!on(a) || !on(b)) continue;
        const s1 = V.dot(V.sub(a, w.p0), e), s2 = V.dot(V.sub(b, w.p0), e);
        const [from, toPt] = s1 <= s2 ? [a, b] : [b, a];
        return { panel: w.panel, A: from, B: toPt, e, u: w.u, v, len: Math.abs(s2 - s1) };
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------- the feature
/** The kernel's part: FEATURES.sheetroll. lib = the helpers of sheet-mesh.js. */
export function installSheetRoll(FEATURES, lib) {
  const { fail, sketchOf, bodyFaces, resolveDir, stateFor, edit, store, newState, needBody, pickedEdge, straightEdge, relief, sweep, segCount, allowance, rmin } = lib;

  const say = (fn) => {
    try { return fn(); } catch (e) {
      if (!e.roll) throw e;
      return fail(t('sheet.roll.err.' + e.roll, e.params || {}));
    }
  };

  /** The axis of a roll that stands alone: a centre line of its sketch, a reference axis, or a straight edge → { o, d } in space. */
  function axisOf(ctx, f, sk, frame) {
    if (f.axis === null || f.axis === undefined) {
      const l = sk.entities.find((e) => e.type === 'line' && e.construction);
      if (!l) fail(t('sheet.roll.err.axis'));
      const a = V.toWorld(frame, ...pointXY(sk, l.p1)), b = V.toWorld(frame, ...pointXY(sk, l.p2));
      return { o: a, d: V.norm(V.sub(b, a)) };
    }
    if (f.axis.kind === 'edge') {
      const B = needBody(ctx), er = B.edges[findEdge(B.edges, f.axis.edge)];
      if (!er) fail(t('sheet.roll.err.axis_gone'));
      if (er.type !== 'line') fail(t('sheet.roll.err.axis_straight'));
      return { o: er.a, d: V.norm(V.sub(er.b, er.a)) };
    }
    return resolveDir(f.axis, ctx);
  }

  /** The sheet piece of a section turned round an axis, its solid and its face names. */
  function build(ctx, f, st, o) {
    const { g, chain, side, aDrawn, warnings } = o;   // g = { o, a, er, et }: the frame of the turn
    const th = st.t, r3 = Math.max(st.r, rmin * th), res = ctx.part.resolution || 64;
    const full = f.angle >= 360 - 1e-9;
    if (full && !(f.gap > 0)) fail(t('sheet.roll.err.no_gap'));
    const allow = (theta, r) => allowance(st, theta, r, warnings);
    const drawn = say(() => filletChain(chain, { side, r: r3, th }));
    const sec = say(() => thickSection(drawn, { side, th, k: st.k, allow, res }));
    const unroll = (theta) => say(() => unrollOf(sec, { mode: f.unroll, unrollR: f.unrollR, unrollL: f.unrollL, theta, th, allow }));
    let phi = f.angle * DEG, un = unroll(phi);
    if (full) {   // the seam gap, at the neutral layer the flat is measured on
      if (!(f.gap < Math.PI * un.R)) fail(t('sheet.roll.err.gap', { gap: n4(f.gap) }));
      phi = TAU - f.gap / un.R;
      un = unroll(phi);
    }
    const nseg = segCount(phi, res), eps = 2e-5 * Math.max(1, th);
    const lastX = Math.max(...sec.loop.map((p) => p[0]));
    const back = o.joined ? eps : 0;   // a hair back into the sheet, so the two solids are one
    const solid = sweep(ctx, sec.loop, nseg + (back ? 1 : 0), (x, y, i) => {
      const k = i - (back ? 1 : 0);
      if (k < 0) return V.add(space(g, 0, x, y), V.mul(g.et, -back));
      return space(g, phi * k / nseg, x, y);
    }, o.left);

    // the faces, by name
    const nm = (k) => `${f.id}.side:${k}`;   // i18n-ignore: a face name (identifier)
    const onAxis = (y) => V.add(g.o, V.mul(g.a, y));
    const surfOf = (name, s) => {
      if (s.type === 'arc') return MF.torus(name, onAxis(s.c[1]), g.a, Math.abs(s.c[0]), s.r);
      if (Math.abs(s.b[0] - s.a[0]) <= 1e-9) return MF.cylinder(name, g.o, g.a, s.a[0]);
      if (Math.abs(s.b[1] - s.a[1]) <= 1e-9) return MF.plane(name, g.a, onAxis(s.a[1]));
      const slope = (s.b[0] - s.a[0]) / (s.b[1] - s.a[1]), ya = s.a[1] - s.a[0] / slope;
      return MF.cone(name, onAxis(ya), slope > 0 ? g.a : V.mul(g.a, -1), Math.abs(slope));
    };
    const surfs = [];
    sec.pieces.forEach((p, i) => { surfs.push(surfOf(nm((aDrawn ? 'in' : 'out') + i), p.a), surfOf(nm((aDrawn ? 'out' : 'in') + i), p.b)); });
    for (const [key, p, end] of [['edge0', sec.pieces[0], 'a'], ['edge1', sec.pieces[sec.pieces.length - 1], 'b']]) {
      surfs.push(surfOf(nm(key), { type: 'line', a: p.a[end], b: p.b[end] }));
    }
    const e0 = spin(g, 0), e1 = spin(g, phi);
    surfs.push(MF.plane(`${f.id}.start`, e0.et, g.o), MF.plane(`${f.id}.end`, e1.et, g.o));   // i18n-ignore: face names

    const piece = {
      k: 'roll', parent: o.parent || null, g, phi, nseg, side, aDrawn, un, total: sec.total, frame: null, fid: f.id, name: f.name,
      cuts: sec.pieces.map((p) => ({ a: p.a, b: p.b, s0: p.s0, len: p.len, corner: p.corner, theta: p.theta, ri: p.ri, al: p.al })),
      r: st.r, ends: [], size: lastX + Math.max(...sec.loop.map((p) => Math.abs(p[1]))),
      // the least radius the sheet is curved to (its inner face), for Check sheet metal
      rollR: Math.min(Infinity, ...sec.pieces.flatMap((p) => (p.a.type === 'line' ? (p.nx > 1e-9 ? [p.a.a, p.a.b, p.b.a, p.b.b].map((q) => q[0] / p.nx) : []) : p.corner ? [] : [p.ri]))),
    };
    return { piece, sec, un, phi, solid, surfs };
  }

  /** The straight stretches of face A at the two ends, as walls a flange or a hem can take. */
  function endWalls(st, piece, sec, atStart) {
    const g = piece.g;
    for (const [phi, sense] of [...(atStart ? [[0, -1]] : []), [piece.phi, 1]]) {
      const e = spin(g, phi);
      sec.pieces.forEach((p, i) => {
        if (p.a.type !== 'line') return;
        const face = piece.aDrawn ? p.a : p.b, other = piece.aDrawn ? p.b : p.a;
        const p0 = space(g, phi, ...face.a), p1 = space(g, phi, ...face.b);
        const u = V.mul(e.et, sense);
        const n2 = unit2(left2(sub2(face.b, face.a)));
        const s = Math.sign(dot2(sub2(face.a, other.a), n2)) || 1;
        const v = V.norm(V.add(V.mul(e.er, n2[0] * s), V.mul(g.a, n2[1] * s)));   // face A's outward normal
        const x = V.norm(V.sub(p1, p0)), nB = V.mul(v, -1);
        const y = u;
        const o0 = rollFlat(piece, phi, p.s0), o1 = rollFlat(piece, phi, p.s0 + p.len), past = rollFlat(piece, phi + sense * 1e-4, p.s0);
        const fx = unit2(sub2(o1, o0)), fy = unit2(sub2(past, o0));
        piece.ends.push({ p0, p1, u, v, panel: { id: `${piece.id}:w${i}${sense > 0 ? 'e' : 's'}`, k: 'wall', o: p0, x, y, nB, flat: { fo: o0, fx, fy }, aUp: piece.aUp } });
      });
    }
  }

  FEATURES.sheetroll = (f, ctx) => (f.edge ? joined(f, ctx) : alone(f, ctx));

  function alone(f, ctx) {
    if (!f.sketch) fail(t('sheet.roll.err.pick'));
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const own = f.t !== undefined;
    const st = edit(own ? newState(f, 'bent', f) : stateFor(ctx, f), f);
    const chain0 = say(() => sketchChain(sk));
    const axis = axisOf(ctx, f, sk, frame);
    // the axis lies in the sketch's plane
    const size = Math.max(1, ...chain0.flatMap((p) => [len2(p.a), len2(p.b)]));
    if (Math.abs(V.dot(axis.d, frame.n)) > 1e-6 || Math.abs(V.dot(V.sub(axis.o, frame.o), frame.n)) > 1e-5 * size) fail(t('sheet.roll.err.axis_plane'));
    const o2 = V.toPlane(frame, axis.o), d2 = [V.dot(axis.d, frame.x), V.dot(axis.d, frame.y)];
    const chain = say(() => toMeridian(chain0, o2, d2));
    // the frame of the turn: er from the axis towards the profile, a along it
    const a = V.norm(axis.d), d = unit2(d2), sample = sub2(chain0[0].a, o2), sg = cr2(d, sample) > 0 ? 1 : -1;
    const er = V.norm(V.add(V.mul(frame.x, -d[1] * sg), V.mul(frame.y, d[0] * sg)));
    const et = V.mul(V.cross(a, er), f.flip ? -1 : 1);
    const o = V.add(axis.o, V.mul(a, -V.dot(V.sub(axis.o, frame.o), a)));   // the foot of the sketch origin on the axis
    const shift = V.dot(V.sub(o, axis.o), a);
    const moved = chain.map((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Array.isArray(v) ? [v[0], v[1] - shift] : v])));
    const side = defaultSide(moved) * (f.reverse ? -1 : 1);
    const left = V.dot(V.cross(er, a), et) < 0;   // (x, y, turn) left-handed: the sweep turns the section round
    const warnings = [];
    // beside what the sheet already has in the flat
    let beside = 0;
    for (const p of st.pieces) {
      if (p.k === 'panel' && p.region) for (const [u, w] of p.region.flat()) beside = Math.max(beside, p.flat.fo[0] + u * p.flat.fx[0] + w * p.flat.fy[0] + 10);
      if (p.k === 'roll') for (const q of rollKeyPoints(p)) beside = Math.max(beside, q[0] + 10);
    }
    const made = build(ctx, f, st, { g: { o, a, er, et }, chain: moved, side, aDrawn: true, left, warnings });
    const { piece, sec, un } = made;
    piece.aUp = true;
    // seen from face A the pattern is not mirrored: (turn, developed) has the handedness of (et, the travel direction) there
    const t0 = dirAt(sec.pieces[0].a, 0), tan0 = V.add(V.mul(er, t0[0]), V.mul(a, t0[1]));
    const nl = mul2(left2(t0), -side), nA = V.add(V.mul(er, nl[0]), V.mul(a, nl[1]));
    const m = V.dot(V.cross(et, tan0), nA) >= 0 ? 1 : -1;
    if (un.kind === 'cone') {
      const turn = -m * (Math.sign(un.s2 - un.s1) || 1);
      const rr = Math.max(Math.abs(un.s1), Math.abs(un.s2));
      piece.frame = { fo: [beside ? beside + rr : 0, 0], turn };
    } else piece.frame = { fo: [beside, 0], across: [1, 0], along: [0, 1], y0: 0, yd: m };
    const p = st.add(piece);
    endWalls(st, p, sec, true);
    if (own) st.kind = 'bent';
    const warning = store(ctx, f, st, warnings);
    return { tools: [{ m: made.solid, op: 'add', surfs: made.surfs }], warning, info: rollInfo(made) };
  }

  const rollInfo = (made) => ({ roll: { kind: made.un.kind, angle: made.phi / DEG, radius: made.un.markR, unrolled: made.un.kind === 'cone' ? null : made.phi * made.un.R, developed: made.sec.total, stretch: made.un.stretch, shrink: made.un.shrink, corners: made.sec.pieces.filter((p) => p.corner).length } });

  /** Joined to a straight edge: the edge's end face is the start of the roll; the axis stands `radius` out on the picked side. */
  function joined(f, ctx) {
    const st = edit(stateFor(ctx, f), f);
    const B = needBody(ctx);
    const er = pickedEdge(ctx, B, f.edge);
    if (er.type !== 'line') fail(t('sheet.err.straight'));
    const ed = straightEdge(ctx, st, B, er, f.flip);
    const th = st.t, rad = f.radius;
    if (!(rad > 1e-9)) fail(t('sheet.roll.err.radius'));
    const { A, e, u, v, panel } = ed;
    const g = { o: V.add(A, V.mul(v, rad)), a: e, er: V.mul(v, -1), et: u };
    // the section, x from the axis (the edge's face at `rad`, the other face at rad + t), y along the edge from A
    let chain, o0 = 0, o1 = 0;
    if (f.sketch) {
      const { sk, frame } = sketchOf(ctx, f.sketch);
      const tol = 1e-4 * Math.max(1, ed.len);
      const pts = say(() => sketchChain(sk));
      const to = (q) => { const d = V.sub(V.toWorld(frame, q[0], q[1]), A); if (Math.abs(V.dot(d, u)) > tol) fail(t('sheet.roll.err.sketch_plane')); return [rad - V.dot(d, v), V.dot(d, e)]; };
      chain = pts.map((p) => (p.type === 'line' ? { type: 'line', a: to(p.a), b: to(p.b) } : { type: 'arc', c: to(p.c), r: p.r, a: to(p.a), b: to(p.b), mid: to(p.mid) }));
      // its first line lies in the sheet at the edge: along it, on one of the two faces
      const onSheet = (p) => p.type === 'line' && Math.abs(p.a[0] - p.b[0]) <= tol && (Math.abs(p.a[0] - rad) <= tol || Math.abs(p.a[0] - rad - th) <= tol)
        && Math.min(p.a[1], p.b[1]) >= -tol && Math.max(p.a[1], p.b[1]) <= ed.len + tol;
      if (!onSheet(chain[0])) {
        const rev = [...chain].reverse().map((p) => ({ ...p, a: p.b, b: p.a }));
        if (!onSheet(rev[0])) fail(t('sheet.roll.err.first_line'));
        chain = rev;
      }
      if (chain.some((p) => Math.min(p.a[0], p.b[0]) <= 1e-6)) fail(t('sheet.roll.err.crosses'));
    } else {
      [o0, o1] = f.offsets;
      if (!(ed.len - o0 - o1 > 1e-6)) fail(t('sheet.err.offsets', { len: n4(ed.len) }));
      chain = [{ type: 'line', a: [rad, o0], b: [rad, ed.len - o1] }];
    }
    // the drawn face starts in one face of the sheet; the thickness goes into the sheet's own
    const first = chain[0], dy = Math.sign(first.b[1] - first.a[1]) || 1;
    const onV = Math.abs(first.a[0] - rad) <= 1e-3;
    const side = (onV ? 1 : -1) * -dy;   // left of +y is −x
    const aIsV = V.dot(v, panel.nB) < 0;   // face A is the picked face
    const aDrawn = aIsV === onV;
    const warnings = [];
    const left = V.dot(V.cross(g.er, g.a), g.et) < 0;
    const made = build(ctx, f, st, { g, chain, side, aDrawn, left, warnings, parent: panel.id, joined: true });
    const { piece, sec } = made;
    const flatAt = (p) => { const d = V.sub(p, panel.o), x = V.dot(d, panel.x), y = V.dot(d, panel.y); return [panel.flat.fo[0] + x * panel.flat.fx[0] + y * panel.flat.fy[0], panel.flat.fo[1] + x * panel.flat.fx[1] + y * panel.flat.fy[1]]; };
    const linOf = (d) => { const x = V.dot(d, panel.x), y = V.dot(d, panel.y); return [x * panel.flat.fx[0] + y * panel.flat.fy[0], x * panel.flat.fx[1] + y * panel.flat.fy[1]]; };
    const SA = aIsV ? A : V.sub(A, V.mul(v, th));
    piece.aUp = panel.aUp;
    piece.frame = { fo: flatAt(SA), across: linOf(u), along: linOf(e), y0: first.a[1], yd: dy };
    const p = st.add(piece);
    endWalls(st, p, sec, false);
    const tools = [];
    if (!f.sketch && f.relief === 'rect') {
      const w = f.reliefWidth;
      if (o0 > 1e-9) tools.push(relief(ctx, f, st, ed, Math.max(0, o0 - w), o0, st.r, 0));
      if (o1 > 1e-9) tools.push(relief(ctx, f, st, ed, ed.len - o1, Math.min(ed.len, ed.len - o1 + w), st.r, 1));
    }
    const warning = store(ctx, f, st, warnings);
    return { tools: [...tools.filter(Boolean), { m: made.solid, op: 'add', surfs: made.surfs }], warning, info: { ...rollInfo(made), edgeLen: ed.len } };
  }
}
