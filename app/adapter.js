/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only, and the English kept until the keys are in a language file. */
/**
 * adapter.js — 0.16 MW.1627: the Printed hardware kind Adapter, DOM-free: a hollow piece from one outline to another, with a straight collar at
 * each end. Millimetres, 64-bit. Our own design.
 *
 * Frame: z up from the plane. End A is centred on the origin; end B is centred on (adOffX, adOffY) and turned by adTurn degrees.
 * Stack: collar A (0 .. cA), the transition (cA .. cA + height), collar B (.. + cB). Shapes: circle, rect, rounded, polygon.
 * The typed outline is the inside or the outside of the piece (adSizes); the other skin is that outline moved out or in by the wall.
 *
 * Matching the two ends: both outlines are cut by the same rays about their own centres, so every ring has one point per ray, each outline keeps
 * its corners, and the skin between them cannot fold over (each level is star-shaped about its own centre). Two unturned rectangles, or two
 * unturned polygons with the same number of sides, are matched corner to corner instead, so their sides stay flat.
 *
 * The wall on a leaning skin: the other skin of the transition is moved by wall × k, k = 1 / cos(lean) of the steepest place, then the thinnest
 * wall is measured on the finished surfaces and k raised until it is no thinner than typed. Collars are moved by the wall exactly.
 */
import { has, lazyStrings } from './i18n.js';

export const ADAPTER_SHAPES = ['circle', 'rect', 'rounded', 'polygon'];
export const ADAPTER_SIZES = ['inside', 'outside'];
export const ADAPTER_MAX_LEAN = 70;      // degrees from upright: steeper than this is refused
export const ADAPTER_MAX_SIDES = 64;
export const ADAPTER_DEFAULTS = {
  op: 'new', height: 50, wall: 2, adSizes: 'inside',
  adA: 'circle', adADia: 40, adALen: 40, adAWid: 40, adARad: 5, adASides: 6, adACol: 10,
  adB: 'rect', adBDia: 40, adBLen: 60, adBWid: 30, adBRad: 5, adBSides: 6, adBCol: 10,
  adOffX: 0, adOffY: 0, adTurn: 0,
};
export const ADAPTER_LENGTHS = ['adADia', 'adALen', 'adAWid', 'adARad', 'adACol', 'adBDia', 'adBLen', 'adBWid', 'adBRad', 'adBCol', 'adOffX', 'adOffY'];
export const ADAPTER_FIELDS = ['adADia', 'adALen', 'adAWid', 'adARad', 'adASides', 'adACol', 'adBDia', 'adBLen', 'adBWid', 'adBRad', 'adBSides', 'adBCol', 'height', 'wall', 'adOffX', 'adOffY', 'adTurn'];
const R6 = (v) => +Number(v).toPrecision(6);
const TAU = 2 * Math.PI;

/** Whether Properties lists an adapter number now. */
export function adapterShows(f, k) {
  const m = /^ad([AB])(Dia|Len|Wid|Rad|Sides|Col)$/.exec(k);
  if (!m) return true;
  const s = f['ad' + m[1]];
  switch (m[2]) {
    case 'Dia': return s === 'circle' || s === 'polygon';
    case 'Len': case 'Wid': return s === 'rect' || s === 'rounded';
    case 'Rad': return s === 'rounded';
    case 'Sides': return s === 'polygon';
    default: return true;
  }
}

const endOf = (f, e) => ({ shape: f['ad' + e], dia: f[`ad${e}Dia`], len: f[`ad${e}Len`], wid: f[`ad${e}Wid`], rad: f[`ad${e}Rad`], sides: f[`ad${e}Sides`], col: f[`ad${e}Col`] });

/** The typed outline of an end as a convex polygon (counter-clockwise, centred on the origin). */
export function adapterOutline(end, res) {
  if (end.shape === 'circle') return Array.from({ length: res }, (_, i) => [end.dia / 2 * Math.cos(TAU * i / res), end.dia / 2 * Math.sin(TAU * i / res)]);
  if (end.shape === 'polygon') {
    const n = end.sides;   // a flat side faces -y
    return Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + Math.PI / n + TAU * i / n; return [end.dia / 2 * Math.cos(a), end.dia / 2 * Math.sin(a)]; });
  }
  const x = end.len / 2, y = end.wid / 2, r = end.shape === 'rounded' ? Math.min(end.rad, x, y) : 0;
  if (!(r > 0)) return [[x, -y], [x, y], [-x, y], [-x, -y]];
  const n = Math.max(3, Math.round(res / 4)), out = [];
  for (const [cx, cy, a0] of [[x - r, -(y - r), -Math.PI / 2], [x - r, y - r, 0], [-(x - r), y - r, Math.PI / 2], [-(x - r), -(y - r), Math.PI]]) {
    for (let i = 0; i <= n; i++) {
      const a = a0 + (Math.PI / 2) * i / n, p = [cx + r * Math.cos(a), cy + r * Math.sin(a)], q = out[out.length - 1];
      if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) out.push(p);
    }
  }
  if (Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 1e-9) out.pop();
  return out;
}

/** A convex polygon with every side moved by d (+ out, - in): the half planes of the moved sides cut a large square. */
export function offsetConvex(poly, d) {
  let size = 0; for (const [x, y] of poly) size = Math.max(size, Math.abs(x), Math.abs(y));
  const B = 4 * (size + Math.abs(d)) + 10;
  let out = [[-B, -B], [B, -B], [B, B], [-B, B]];
  for (let i = 0; i < poly.length && out.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!(L > 1e-12)) continue;
    const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L, c = nx * a[0] + ny * a[1] + d;
    const next = [];
    for (let j = 0; j < out.length; j++) {
      const p = out[j], q = out[(j + 1) % out.length], sp = nx * p[0] + ny * p[1] - c, sq = nx * q[0] + ny * q[1] - c;
      if (sp <= 1e-9) next.push(p);
      if ((sp < -1e-9 && sq > 1e-9) || (sp > 1e-9 && sq < -1e-9)) { const u = sp / (sp - sq); next.push([p[0] + u * (q[0] - p[0]), p[1] + u * (q[1] - p[1])]); }
    }
    out = next.filter((p, j) => { const q = next[(j + 1) % next.length]; return next.length < 2 || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-8; });
  }
  return out;
}

const turned = (poly, deg) => {
  if (!deg) return poly;
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
  return poly.map(([x, y]) => [x * c - y * s, x * s + y * c]);
};
const START = -Math.PI + 0.001234;
const angleOf = ([x, y]) => { let a = Math.atan2(y, x); if (a < START) a += TAU; return a; };

/** Where the ray at angle a from the origin leaves a convex polygon that holds the origin. */
function rayHit(poly, a) {
  const ux = Math.cos(a), uy = Math.sin(a);
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], nx = q[1] - p[1], ny = p[0] - q[0], den = nx * ux + ny * uy;
    if (den > 1e-12) { const t = (nx * p[0] + ny * p[1]) / den; if (t < best) best = t; }
  }
  return [best * ux, best * uy];
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The distance from p to the triangle abc (Ericson's closest point). */
function pointTri(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  const at = (q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  if (d1 <= 0 && d2 <= 0) return at(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return at([a[0] + v * ab[0], a[1] + v * ab[1], a[2] + v * ab[2]]); }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return at([a[0] + w * ac[0], a[1] + w * ac[1], a[2] + w * ac[2]]); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return at([b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])]); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return at([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}

/** Flat matching: both outlines have their corners in the same order and every side of one is parallel to the matching side of the other. */
const flatPair = (f) => !f.adTurn && ((f.adA === 'rect' && f.adB === 'rect') || (f.adA === 'polygon' && f.adB === 'polygon' && f.adASides === f.adBSides));

/** The rings and the two skins for a wall factor k. */
function skins(f, res, k) {
  const A = endOf(f, 'A'), B = endOf(f, 'B'), w = f.wall, H = f.height, sign = f.adSizes === 'inside' ? 1 : -1;
  const pA = adapterOutline(A, res), pB = turned(adapterOutline(B, res), f.adTurn), flat = flatPair(f);
  const wk = w * k, lean = wk - w > 1e-9 && H > 0;
  const shapes = { A0: pA, B0: pB, Aw: offsetConvex(pA, sign * w), Bw: offsetConvex(pB, sign * w), Ak: offsetConvex(pA, sign * wk), Bk: offsetConvex(pB, sign * wk) };
  let angles = null;
  if (!flat) {
    const all = [];
    for (const key of Object.keys(shapes)) for (const p of shapes[key]) all.push(angleOf(p));
    all.sort((a, b) => a - b);
    angles = all.filter((a, i) => i === 0 || a - all[i - 1] > 1e-7);
    if (angles.length > 1 && angles[0] + TAU - angles[angles.length - 1] <= 1e-7) angles.pop();
  }
  const ring = {};
  for (const [key, poly] of Object.entries(shapes)) {
    const pts = flat ? [...poly].sort((p, q) => angleOf(p) - angleOf(q)) : angles.map((a) => rayHit(poly, a));
    const off = key[0] === 'B';
    ring[key] = pts.map(([x, y]) => [x + (off ? f.adOffX : 0), y + (off ? f.adOffY : 0)]);
  }
  const zA = A.col, zB = A.col + H, top = zB + B.col;
  const typed = [], other = [];   // levels: [z, ring]
  const S0 = { inA: zA, inB: zB };
  // two circles on one axis: the thicker cone meets each collar in a true mitre (one circle, a little along the collar), no ledge
  let mitre = null;
  if (lean && f.adA === 'circle' && f.adB === 'circle' && !f.adOffX && !f.adOffY && !f.adTurn) {
    const m = (B.dia - A.dia) / 2 / H, shift = sign * (wk - w) / Math.cos(Math.PI / res) / m;
    if (Math.abs(m) > 1e-9 && (!(A.col > 0) || (zA - shift > 1e-6 && zA - shift < zB)) && (!(B.col > 0) || (zB - shift < top - 1e-6 && zB - shift > zA))) mitre = shift;
  }
  if (H > 0) {
    if (A.col > 0) typed.push([0, 'A0']);
    typed.push([zA, 'A0'], [zB, 'B0']);
    if (B.col > 0) typed.push([top, 'B0']);
  }
  if (H > 0 && mitre !== null) {
    if (A.col > 0) other.push([0, 'Aw'], [zA - mitre, 'Aw']); else other.push([zA, 'Ak']);
    if (B.col > 0) other.push([zB - mitre, 'Bw'], [top, 'Bw']); else other.push([zB, 'Bk']);
  } else if (H > 0) {
    // where the slope starts, the thicker skin reaches a wall's length into the collar: a skin of the thinner collar met at the corner itself would
    // pass closer than the wall to the leaning face beside it
    const inA = lean ? zA - Math.min(w, A.col) : zA, inB = lean ? zB + Math.min(w, B.col) : zB;
    if (inA > 0) { other.push([0, 'Aw']); if (lean) other.push([inA, 'Aw']); }
    if (lean) { other.push([inA, 'Ak']); if (zA - inA > 1e-9) other.push([zA, 'Ak']); } else other.push([zA, 'Aw']);
    other.push([zB, lean ? 'Bk' : 'Bw']);
    if (lean && inB - zB > 1e-9) other.push([inB, 'Bk']);
    if (top - inB > 1e-9) { if (lean) other.push([inB, 'Bw']); other.push([top, 'Bw']); }
    S0.inA = inA; S0.inB = inB;
  } else {
    typed.push([0, 'A0'], [top, 'A0']);
    other.push([0, 'Aw'], [top, 'Aw']);
  }
  const n = ring.A0.length;
  const level = ([z, key]) => ring[key].map(([x, y]) => [x, y, z]);
  return { n, top, zA, zB, inA: S0.inA, inB: S0.inB, flat, typed: typed.map(level), other: other.map(level), inside: sign > 0, ring };
}

/** The triangles (as point triples) of a skin, band by band. */
function bandTris(levels, n) {
  const out = [];
  for (let b = 0; b + 1 < levels.length; b++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p = levels[b], q = levels[b + 1];
    out.push({ i, b, tri: [p[i], p[j], q[j]] }, { i, b, tri: [p[i], q[j], q[i]] });
  }
  return out;
}

/** The thinnest wall between the two skins: points of each (corners, side middles, centres) against the other's triangles near the same ray. */
function thinnest(S) {
  const n = S.n, win = Math.max(8, Math.ceil(n / 10));
  const one = bandTris(S.typed, n), two = bandTris(S.other, n);
  let least = Infinity;
  const scan = (from, to) => {
    const byRay = Array.from({ length: n }, () => []);
    for (const { i, tri } of to) {   // with its box, so a far triangle is skipped at once
      const box = [0, 1, 2].map((c) => [Math.min(tri[0][c], tri[1][c], tri[2][c]), Math.max(tri[0][c], tri[1][c], tri[2][c])]);
      byRay[i].push([tri, box[0][0], box[0][1], box[1][0], box[1][1], box[2][0], box[2][1]]);
    }
    const seen = new Set();
    for (const { i, tri } of from) {
      const [a, b, c] = tri, mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      for (const p of [a, b, c, mid(a, b), mid(b, c), mid(c, a), [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]]) {
        const key = p[0].toFixed(5) + ',' + p[1].toFixed(5) + ',' + p[2].toFixed(5);
        if (seen.has(key)) continue;
        seen.add(key);
        const span = 2 * win + 1 >= n ? n : 2 * win + 1;
        for (let s = 0; s < span; s++) for (const u of byRay[((i - win + s) % n + n) % n]) {
          const [v, x0, x1, y0, y1, z0, z1] = u;
          if (p[2] < z0 - least || p[2] > z1 + least || p[0] < x0 - least || p[0] > x1 + least || p[1] < y0 - least || p[1] > y1 + least) continue;
          const d = pointTri(p, v[0], v[1], v[2]);
          if (d < least) least = d;
        }
      }
    }
  };
  scan(one, two); scan(two, one);
  return least;
}

/** The steepest lean from upright of the typed skin's transition (degrees), and the wall factor it asks for. */
function leanOf(S) {
  let most = 0;
  for (const { tri } of bandTris(S.typed, S.n)) {
    const nv = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])), L = Math.hypot(...nv);
    if (L > 1e-12) most = Math.max(most, Math.asin(Math.min(1, Math.abs(nv[2]) / L)));
  }
  return most;
}

/** What is wrong with the typed values alone → [key, values] or null. */
function typedProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0, nn = (v) => Number.isFinite(v) && v >= 0;
  if (!ADAPTER_SHAPES.includes(f.adA) || !ADAPTER_SHAPES.includes(f.adB) || !ADAPTER_SIZES.includes(f.adSizes)) return ['hardware.err.kind'];
  if (!pos(f.wall)) return ['hardware.err.positive'];
  if (!nn(f.height)) return ['hardware.err.positive'];
  if (![f.adOffX, f.adOffY, f.adTurn].every(Number.isFinite)) return ['hardware.err.positive'];
  let smallest = Infinity;
  for (const e of ['A', 'B']) {
    const end = endOf(f, e);
    if (!nn(end.col)) return ['hardware.err.positive'];
    if (end.shape === 'polygon') {
      if (!(Number.isInteger(end.sides) && end.sides >= 3 && end.sides <= ADAPTER_MAX_SIDES)) return ['hardware.err.adapter_sides', { end: e, min: 3, max: ADAPTER_MAX_SIDES }];
      if (!pos(end.dia)) return ['hardware.err.positive'];
      smallest = Math.min(smallest, end.dia * Math.cos(Math.PI / end.sides));
    } else if (end.shape === 'circle') {
      if (!pos(end.dia)) return ['hardware.err.positive'];
      smallest = Math.min(smallest, end.dia);
    } else {
      if (!pos(end.len) || !pos(end.wid)) return ['hardware.err.positive'];
      if (end.shape === 'rounded' && !(nn(end.rad) && end.rad <= Math.min(end.len, end.wid) / 2 + 1e-9)) return ['hardware.err.adapter_radius', { end: e, max: R6(Math.min(end.len, end.wid) / 2) }];
      smallest = Math.min(smallest, end.len, end.wid);
    }
  }
  if (f.wall > smallest / 2 + 1e-9) return ['hardware.err.adapter_wall', { wall: R6(f.wall), size: R6(smallest), max: R6(smallest / 2) }];
  if (f.height === 0) {
    const a = adapterOutline(endOf(f, 'A'), 64), b = turned(adapterOutline(endOf(f, 'B'), 64), f.adTurn);
    const same = !f.adOffX && !f.adOffY && a.length === b.length && a.every((p) => b.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6));
    if (!same) return ['hardware.err.adapter_flat'];
    if (!(f.adACol + f.adBCol > 0)) return ['hardware.err.adapter_nothing'];
  }
  return null;
}

const cache = new Map();

/** The whole piece → { problem } or { positions (x y z …), indices, facts, shape }. Pure; kept for the last few sets of values. */
export function adapterBuild(f, res = 64) {
  adapterStrings();
  res = Math.max(8, Math.min(360, Math.round(res)));
  const key = JSON.stringify([res, f.adSizes, f.height, f.wall, ...['adA', 'adB', ...ADAPTER_FIELDS].map((k) => f[k])]);
  let out = cache.get(key);
  if (!out) {
    out = build(f, res);
    if (cache.size > 24) cache.delete(cache.keys().next().value);
    cache.set(key, out);
  }
  return out;
}

function build(f, res) {
  const bad = typedProblem(f);
  if (bad) return { problem: bad };
  let S = skins(f, res, 1);
  const lean = leanOf(S), leanDeg = lean * 180 / Math.PI;
  if (leanDeg > ADAPTER_MAX_LEAN) return { problem: ['hardware.err.adapter_lean', { deg: Math.round(leanDeg), max: ADAPTER_MAX_LEAN }] };
  let k = 1 / Math.cos(lean), thin = 0;
  const w = f.wall;
  for (let pass = 0; pass < 6; pass++) {
    S = skins(f, res, k);
    // an inward skin must keep its corners for every ring (a wall that eats an end away is refused)
    if (Object.values(S.ring).some((r) => r.length < 3 || r.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1])))) return { problem: ['hardware.err.adapter_thick'] };
    thin = thinnest(S);
    if (thin >= w - 1e-7 * Math.max(1, w)) break;
    k *= Math.min(1.5, w / Math.max(thin, w / 4)) * 1.0005;
    if (k > 4) break;
  }
  if (!(thin >= w - 1e-6 * Math.max(1, w))) return { problem: ['hardware.err.adapter_thin', { thin: R6(+thin.toFixed(3)), wall: R6(w) }] };
  // the mesh: outer skin outward, inner skin inward, a flat ring at each end
  const { n } = S, outer = S.inside ? S.other : S.typed, inner = S.inside ? S.typed : S.other;
  const positions = [], indices = [];
  const put = (levels) => levels.map((ring) => ring.map((p) => { positions.push(p[0], p[1], p[2]); return positions.length / 3 - 1; }));
  const O = put(outer), I = put(inner);
  const quad = (a, b, c, d) => indices.push(a, b, c, a, c, d);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let b = 0; b + 1 < O.length; b++) quad(O[b][i], O[b][j], O[b + 1][j], O[b + 1][i]);
    for (let b = 0; b + 1 < I.length; b++) indices.push(I[b][i], I[b + 1][j], I[b][j], I[b][i], I[b + 1][i], I[b + 1][j]);
    quad(O[0][i], I[0][i], I[0][j], O[0][j]);
    const t = O.length - 1, u = I.length - 1;
    quad(O[t][i], O[t][j], I[u][j], I[u][i]);
  }
  let volume = 0;
  const at = (i) => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
  for (let t = 0; t < indices.length; t += 3) volume += dot(at(indices[t]), cross(at(indices[t + 1]), at(indices[t + 2]))) / 6;
  if (!(volume > 0)) return { problem: ['hardware.err.adapter_thick'] };
  const kUsed = f.height > 0 ? k : 1;
  const inside = (e) => {
    const end = endOf(f, e), d = f.adSizes === 'inside' ? 0 : (end.col > 0 ? w : w * kUsed);
    if (end.shape === 'circle') return { shape: 'circle', dia: end.dia - 2 * d / Math.cos(Math.PI / res) };
    if (end.shape === 'polygon') return { shape: 'polygon', sides: end.sides, dia: end.dia - 2 * d / Math.cos(Math.PI / end.sides) };
    return { shape: end.shape, len: end.len - 2 * d, wid: end.wid - 2 * d, rad: end.shape === 'rounded' ? Math.max(0, end.rad - d) : 0 };
  };
  return {
    positions, indices, shape: S, res,
    facts: { volume, thinnest: thin, lean: leanDeg, a: inside('A'), b: inside('B'), top: S.top },
  };
}

/** [message key, values] when the adapter cannot be made, else null. */
export function adapterProblem(f) { return adapterBuild(f, 64).problem || null; }

/** Read a file's adapter into `out` (untrusted input). `need(ok)` throws; `num(v)` = a finite size in range. */
export function readAdapter(f, out, need, num) {
  for (const k of ADAPTER_LENGTHS) {
    if (k === 'adOffX' || k === 'adOffY') need(f[k] === undefined || (typeof f[k] === 'number' && Math.abs(f[k]) <= 1e6));
    else need(f[k] === undefined || num(f[k]));
  }
  need(f.adTurn === undefined || (typeof f.adTurn === 'number' && Math.abs(f.adTurn) <= 3600));
  for (const k of ['adASides', 'adBSides']) need(f[k] === undefined || (Number.isInteger(f[k]) && f[k] >= 0 && f[k] <= 1000));
  for (const k of ['adA', 'adB']) need(f[k] === undefined || ADAPTER_SHAPES.includes(f[k]));
  need(f.adSizes === undefined || ADAPTER_SIZES.includes(f.adSizes));
  for (const k of Object.keys(ADAPTER_DEFAULTS)) if (k !== 'op') out[k] = f[k] === undefined ? ADAPTER_DEFAULTS[k] : f[k];
}

/** 0.16 MW.1627: the English, until the keys are in a language file (which then wins). */
export const ADAPTER_EN = {
  'hardware.ui.kind.adapter': 'Adapter',
  'input.cmd.feature.hardware-adapter': 'Adapter',
  'ui.tb.fmore.hardware_adapter': 'Adapter',
  'ui.tb.fmore.hardware_adapter.title': 'Adapter: a hollow piece from one outline to another (round, rectangle or polygon), with a straight collar at each end',
  'pfit.place.hardware.adapter': 'Adapter',
  'hardware.ui.adapter.sizes': 'Typed sizes are',
  'hardware.ui.adapter.sizes.inside': 'Inside sizes',
  'hardware.ui.adapter.sizes.outside': 'Outside sizes',
  'hardware.ui.adapter.a': 'End A (on the plane)',
  'hardware.ui.adapter.b': 'End B',
  'hardware.ui.adapter.shape.circle': 'Circle',
  'hardware.ui.adapter.shape.rect': 'Rectangle',
  'hardware.ui.adapter.shape.rounded': 'Rounded rectangle',
  'hardware.ui.adapter.shape.polygon': 'Polygon',
  'hardware.label.adapter.adadia': 'A diameter (mm; a polygon: across corners)',
  'hardware.label.adapter.adalen': 'A length, along X (mm)',
  'hardware.label.adapter.adawid': 'A width, along Y (mm)',
  'hardware.label.adapter.adarad': 'A corner radius (mm)',
  'hardware.label.adapter.adasides': 'A sides',
  'hardware.label.adapter.adacol': 'A collar length (mm, 0 = none)',
  'hardware.label.adapter.adbdia': 'B diameter (mm; a polygon: across corners)',
  'hardware.label.adapter.adblen': 'B length, along X (mm)',
  'hardware.label.adapter.adbwid': 'B width, along Y (mm)',
  'hardware.label.adapter.adbrad': 'B corner radius (mm)',
  'hardware.label.adapter.adbsides': 'B sides',
  'hardware.label.adapter.adbcol': 'B collar length (mm, 0 = none)',
  'hardware.label.adapter.height': 'Height of the transition (mm)',
  'hardware.label.adapter.wall': 'Wall (mm)',
  'hardware.label.adapter.adoffx': 'B offset X (mm)',
  'hardware.label.adapter.adoffy': 'B offset Y (mm)',
  'hardware.label.adapter.adturn': 'B turn (°)',
  'hardware.field.adadia': 'A diameter (mm)', 'hardware.field.adalen': 'A length (mm)', 'hardware.field.adawid': 'A width (mm)', 'hardware.field.adarad': 'A corner radius (mm)', 'hardware.field.adasides': 'A sides', 'hardware.field.adacol': 'A collar length (mm)',
  'hardware.field.adbdia': 'B diameter (mm)', 'hardware.field.adblen': 'B length (mm)', 'hardware.field.adbwid': 'B width (mm)', 'hardware.field.adbrad': 'B corner radius (mm)', 'hardware.field.adbsides': 'B sides', 'hardware.field.adbcol': 'B collar length (mm)',
  'hardware.field.adoffx': 'B offset X (mm)', 'hardware.field.adoffy': 'B offset Y (mm)', 'hardware.field.adturn': 'B turn (°)',
  'hardware.ui.facts.adapter': 'Inside: A {a}, B {b}. Thinnest wall {thin} mm. Volume {v} mm³. Steepest lean from upright {lean}°.',
  'hardware.ui.facts.adapter_circle': '{d} mm round',
  'hardware.ui.facts.adapter_rect': '{x} × {y} mm',
  'hardware.ui.facts.adapter_rounded': '{x} × {y} mm, corners {r} mm',
  'hardware.ui.facts.adapter_polygon': '{n} sides, {d} mm across corners',
  'hardware.ui.facts.adapter_note': 'A leaning skin is made thicker sideways so the wall is nowhere thinner than typed; collars keep the typed wall. A lean over 45° may need support when printed standing on end A.',
  'hardware.err.adapter_sides': 'End {end}: a polygon needs a whole number of sides from {min} to {max}.',
  'hardware.err.adapter_radius': 'End {end}: the corner radius can be at most {max} mm.',
  'hardware.err.adapter_wall': 'A wall of {wall} mm is more than half of the smallest size ({size} mm): at most {max} mm.',
  'hardware.err.adapter_flat': 'With no height both ends must be the same shape, not offset or turned. Give the transition a height.',
  'hardware.err.adapter_nothing': 'There is nothing to make: give a height or a collar length.',
  'hardware.err.adapter_lean': 'The wall would lean {deg}° from upright; at most {max}° can be made. Raise the height, or reduce the offset or the difference in size.',
  'hardware.err.adapter_thin': 'The wall would be only {thin} mm in places, under the typed {wall} mm. Raise the height, or reduce the offset or the turn.',
  'hardware.err.adapter_thick': 'The wall leaves no opening. Reduce the wall or enlarge the ends.',
  'hardware.file.bad.adapter': '{name}: the adapter\'s values are damaged.',
};

export function adapterStrings() {
  const strings = lazyStrings();
  for (const [k, v] of Object.entries(ADAPTER_EN)) if (!has(k)) strings[k] = v;
}
